/**
 * ⚡ NovaSpark Mini — Multi-User Session Manager
 *
 * Manages multiple independent Baileys bot instances.
 * Each user has their own isolated session directory, socket, and state.
 *
 * sessions/<phone>/   ← Baileys auth state files
 *
 * The manager is the single source of truth for all running bots.
 * Only the admin panel may call destroySession().
 *
 * By Dev-Ntando
 */
'use strict';

const fs   = require('fs');
const path = require('path');
const pino = require('pino');

const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  DEFAULT_CONNECTION_CONFIG,
} = require('@whiskeysockets/baileys');

const config    = require('./config');
const antiban   = require('./utils/antiban');
const handler   = require('./handler');
const { decodeSession, clearSession } = require('./utils/session');
const welcomeMod  = require('./commands/group/welcome');
const autoProtect = require('./utils/autoprotect');

// ── Root directory for all user sessions ─────────────────────────────────────
const SESSIONS_ROOT = path.resolve(process.env.SESSIONS_ROOT || './sessions');
if (!fs.existsSync(SESSIONS_ROOT)) fs.mkdirSync(SESSIONS_ROOT, { recursive: true });

// ── In-memory registry: phone (string, digits only) → BotInstance ────────────
// BotInstance shape:
//  {
//    phone:       '263786831091',
//    sessionDir:  '/abs/path/sessions/263786831091',
//    connected:   false,
//    socketReady: false,
//    number:      '263786831091',   // populated after open
//    socket:      <Baileys socket | null>,
//    pairRequest: { phone, resolve, reject } | null,
//    qr:          string | null,
//    startedAt:   Date.now(),
//    attempt:     0,
//    destroyed:   false,            // set true after destroySession so retries abort
//  }
const _bots = new Map();   // phone → BotInstance

// ── Helpers ───────────────────────────────────────────────────────────────────
function _log(...args) { console.log('[SessionManager]', ...args); }

function _sessionDir(phone) {
  return path.join(SESSIONS_ROOT, phone);
}

// Mask phone for public display: +263786831091 → +263***1091
function maskPhone(phone) {
  if (!phone) return '—';
  const s = String(phone);
  if (s.length <= 6) return '+' + s;
  return '+' + s.slice(0, 3) + '***' + s.slice(-4);
}

// ── Boot all previously-saved sessions on startup ─────────────────────────────
async function bootSavedSessions() {
  if (!fs.existsSync(SESSIONS_ROOT)) return;
  const dirs = fs.readdirSync(SESSIONS_ROOT).filter(d => {
    const full = path.join(SESSIONS_ROOT, d);
    return fs.statSync(full).isDirectory() && /^\d+$/.test(d);
  });
  _log(`Found ${dirs.length} saved session(s) — booting...`);
  for (const phone of dirs) {
    const credsFile = path.join(SESSIONS_ROOT, phone, 'creds.json');
    if (fs.existsSync(credsFile)) {
      await startBotForPhone(phone);
    }
  }
}

// ── Create / restart a bot instance for a given phone number ─────────────────
async function startBotForPhone(phone) {
  phone = String(phone).replace(/\D/g, '');
  if (!phone) return null;

  // If already in registry and not destroyed, return existing
  if (_bots.has(phone)) {
    const existing = _bots.get(phone);
    if (!existing.destroyed) return existing;
  }

  const sessionDir = _sessionDir(phone);
  if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

  const inst = {
    phone,
    sessionDir,
    connected:   false,
    socketReady: false,
    number:      null,
    socket:      null,
    pairRequest: null,
    qr:          null,
    startedAt:   Date.now(),
    attempt:     0,
    destroyed:   false,
  };
  _bots.set(phone, inst);

  await _connectSocket(inst);
  return inst;
}

// ── Internal: build and wire a Baileys socket for an instance ─────────────────
async function _connectSocket(inst) {
  if (inst.destroyed) return;

  const { state, saveCreds } = await useMultiFileAuthState(inst.sessionDir);

  // Use bundled version — avoids a slow outbound network call on every socket
  // creation (fetchLatestBaileysVersion hits an external server and can stall
  // for several seconds on Render free tier, causing the 30 s pairing timeout).
  const version = DEFAULT_CONNECTION_CONFIG.version;

  const sock = makeWASocket({
    version,
    auth:              state,
    logger:            pino({ level: 'silent' }),
    printQRInTerminal: false,
    generateHighQualityLinkPreview: true,
    ...antiban.socketOptions(),
  });

  inst.socket      = sock;
  inst.socketReady = false;
  inst.qr          = null;

  // ── Start pairing-code watcher immediately after socket is created ─────────
  // We no longer wait for connection.update to set socketReady. The watcher
  // starts here and polls until pairRequest is set by server.js, then calls
  // requestPairingCode as soon as the socket has fired its first connection.update
  // (which sets socketReady = true). This prevents the 30 s server.js timeout
  // from firing before the watcher even has a chance to run.
  ;(async () => {
    // Wait for first connection.update to fire (max 30 s)
    const readyDeadline = Date.now() + 30000;
    while (!inst.socketReady && !inst.destroyed && Date.now() < readyDeadline) {
      await new Promise(r => setTimeout(r, 300));
    }
    if (inst.destroyed) return;

    const pairDeadline = Date.now() + 28000;
    while (Date.now() < pairDeadline) {
      if (inst.destroyed || inst.connected) break;
      if (inst.pairRequest && !state.creds?.registered) {
        const req = inst.pairRequest;
        inst.pairRequest = null;
        if (!req.phone) {
          req.reject(new Error('Pairing phone number is empty'));
          break;
        }
        try {
          await new Promise(r => setTimeout(r, 800));
          const code = await sock.requestPairingCode(req.phone);
          if (!code) throw new Error('Baileys returned an empty pairing code');
          _log(`🔑 Pairing code for +${req.phone}: ${code}`);
          req.resolve(code);
        } catch (e) {
          console.error('[Pair]', e.message);
          req.reject(e);
        }
        break;
      }
      await new Promise(r => setTimeout(r, 300));
    }
    // Reject any leftover request after deadline
    if (inst.pairRequest) {
      const req = inst.pairRequest;
      inst.pairRequest = null;
      req.reject(new Error('Pairing timed out — socket did not receive a pairing request in time'));
    }
  })();

  sock.ev.on('creds.update', saveCreds);

  // ── Connection events ──────────────────────────────────────────────────────
  sock.ev.on('connection.update', async function(update) {
    if (inst.destroyed) return;

    const { connection, lastDisconnect } = update;

    if (update.qr) {
      inst.qr = update.qr;
    }

    if (connection === 'open' || update.isNewLogin) {
      inst.qr = null;
    }

    if (!inst.socketReady) {
      // Mark socket as ready on first connection.update — the pairing watcher
      // (started above when the socket was created) polls this flag.
      // This fires on 'connecting' (the very first WS event from Baileys),
      // so the pairing watcher unblocks as soon as the TCP connection opens.
      inst.socketReady = true;
    }

    if (connection === 'open') {
      inst.attempt   = 0;
      inst.connected = true;
      inst.number    = sock.user?.id?.split(':')[0] || null;
      _log(`✅ Bot online: +${inst.number || inst.phone}`);
      handler.startAutoProtectTickers(sock);

      // ── Notify owner that this session is now live ────────────────────────
      try {
        const ownerNum = [].concat(config.ownerNumber)[0];
        if (ownerNum) {
          const ownerJid  = String(ownerNum).replace(/\D/g, '') + '@s.whatsapp.net';
          const botNumber = inst.number || inst.phone;
          await sock.sendMessage(ownerJid, {
            text: [
              `⚡ *NovaSpark Mini — Session Online*`,
              ``,
              `✅ Bot number *+${botNumber}* has successfully paired and is now live.`,
              ``,
              `🕐 Time: ${new Date().toLocaleString('en-GB', { timeZone: config.timezone })}`,
              `📱 Type *.menu* to see all commands.`,
              ``,
              `_⚡ NovaSpark Mini by Dev-Ntando_`,
            ].join('\n'),
          });
        }
      } catch (notifyErr) {
        console.error('[SessionManager] owner notification failed:', notifyErr.message);
      }
    }

    if (connection === 'close') {
      inst.connected   = false;
      inst.socket      = null;
      inst.socketReady = false;

      const code = lastDisconnect?.error?.output?.statusCode;

      if (code === DisconnectReason.loggedOut) {
        _log(`🔴 Session logged out: ${inst.phone} — clearing & restarting`);
        clearSession(inst.sessionDir);
        inst.attempt = 0;
        if (!inst.destroyed) setTimeout(() => _connectSocket(inst), 3000);
        return;
      }

      if (code === DisconnectReason.restartRequired) {
        if (!inst.destroyed) setTimeout(() => _connectSocket(inst), 2000);
        return;
      }

      // If we disconnected before ever getting a QR or connecting (i.e. during
      // the pairing/QR flow), retry quickly so the user doesn't wait for the
      // full exponential back-off while the /api/qr endpoint is still polling.
      if (!inst.number && inst.attempt === 0) {
        _log(`🔁 Early disconnect (${inst.phone}, code ${code || '?'}) before QR/open — retrying in 2 s`);
        inst.attempt++;
        if (!inst.destroyed) setTimeout(() => _connectSocket(inst), 2000);
        return;
      }

      inst.attempt++;
      const wait = antiban.reconnectDelay(inst.attempt);
      _log(`🔴 Disconnected (${inst.phone}, code ${code || '?'}). Retry in ${(wait/1000).toFixed(1)}s`);
      if (!inst.destroyed) setTimeout(() => _connectSocket(inst), wait);
    }
  });

  // ── Messages ───────────────────────────────────────────────────────────────
  sock.ev.on('messages.upsert', async function(obj) {
    if (inst.destroyed) return;
    const { messages, type } = obj;
    if (type !== 'notify') return;
    for (const msg of messages) {
      try { await handler.handleMessage(sock, msg); } catch (e) {
        console.error('[Handler]', e.message);
      }
    }
  });

  // ── Group participant events ───────────────────────────────────────────────
  sock.ev.on('group-participants.update', async function(ev) {
    if (inst.destroyed) return;
    try { await welcomeMod.handleParticipantUpdate(sock, ev); } catch {}
    try { await autoProtect.handleParticipantUpdate(sock, ev); } catch {}
  });
}

// ── Destroy / permanently delete a session (admin only) ───────────────────────
async function destroySession(phone) {
  phone = String(phone).replace(/\D/g, '');
  const inst = _bots.get(phone);

  if (inst) {
    inst.destroyed = true;
    if (inst.socket) {
      try { await inst.socket.logout(); } catch {}
      try { inst.socket.end(undefined); } catch {}
    }
    _bots.delete(phone);
  }

  // Wipe session files from disk
  const sessionDir = _sessionDir(phone);
  if (fs.existsSync(sessionDir)) {
    try {
      fs.readdirSync(sessionDir).forEach(f => {
        try { fs.unlinkSync(path.join(sessionDir, f)); } catch {}
      });
      fs.rmdirSync(sessionDir);
    } catch (e) { console.error('[SessionManager] cleanup error:', e.message); }
  }

  _log(`🗑️  Session destroyed: ${phone}`);
  return true;
}

// ── Public getters ─────────────────────────────────────────────────────────────
function getBot(phone) {
  return _bots.get(String(phone).replace(/\D/g, '')) || null;
}

function getAllBots() {
  return Array.from(_bots.values());
}

// Return safe public snapshot of all bots (no socket refs, masked numbers)
function getPublicSnapshot() {
  return Array.from(_bots.values()).map(inst => ({
    phone:       inst.phone,
    maskedPhone: maskPhone(inst.number || inst.phone),
    connected:   inst.connected,
    socketReady: inst.socketReady,
    uptime:      Math.floor((Date.now() - inst.startedAt) / 1000),
    startedAt:   new Date(inst.startedAt).toISOString(),
  }));
}

// Return admin snapshot (full phone numbers, for admin panel only)
function getAdminSnapshot() {
  return Array.from(_bots.values()).map(inst => ({
    phone:       inst.phone,
    number:      inst.number,
    connected:   inst.connected,
    socketReady: inst.socketReady,
    uptime:      Math.floor((Date.now() - inst.startedAt) / 1000),
    startedAt:   new Date(inst.startedAt).toISOString(),
    hasQR:       !!inst.qr,
  }));
}

module.exports = {
  bootSavedSessions,
  startBotForPhone,
  destroySession,
  getBot,
  getAllBots,
  getPublicSnapshot,
  getAdminSnapshot,
  maskPhone,
  SESSIONS_ROOT,
};

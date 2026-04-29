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

// ── WA version cache — fetched once on first socket creation ─────────────────
// DEFAULT_CONNECTION_CONFIG.version goes stale quickly; WA rejects old versions
// with an immediate "Connection Failure". We fetch the latest from WA's CDN
// on startup and cache it for all subsequent socket creations.
let _cachedVersion    = null;
let _versionFetchedAt = 0;
const VERSION_TTL_MS  = 6 * 60 * 60 * 1000; // refresh every 6 hours

async function _getVersion() {
  if (_cachedVersion && (Date.now() - _versionFetchedAt) < VERSION_TTL_MS) return _cachedVersion;
  try {
    const { version } = await fetchLatestBaileysVersion();
    _cachedVersion    = version;
    _versionFetchedAt = Date.now();
    _log('WA version:', version.join('.'));
  } catch (e) {
    // Network error — keep existing cache or fall back to bundled
    if (!_cachedVersion) _cachedVersion = DEFAULT_CONNECTION_CONFIG.version;
    _log('fetchLatestBaileysVersion failed, using cached/bundled:', e.message);
  }
  return _cachedVersion;
}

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
  // Pre-fetch WA version before booting any sessions so the first socket
  // creation doesn't block waiting on the network call.
  await _getVersion();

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
    qrAt:        null,   // timestamp of last QR update (ms); used by /api/qr for staleness detection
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

  // Fetch latest WA version (cached after first call).
  // DEFAULT_CONNECTION_CONFIG.version goes stale; WA rejects old versions
  // immediately with "Connection Failure", breaking both QR and pairing.
  const version = await _getVersion();

  const sock = makeWASocket({
    version,
    auth:              state,
    logger:            pino({ level: 'silent' }),
    printQRInTerminal: false,
    mobile:            false,
    generateHighQualityLinkPreview: true,
    ...antiban.socketOptions(),
  });

  inst.socket      = sock;
  inst.socketReady = false;
  inst.qr          = null;
  inst.qrAt        = null;

  // ── Start pairing-code watcher immediately after socket is created ─────────
  // The watcher is bound to THIS socket instance. It waits until the socket
  // has reached the 'connecting' or 'open' state (socketReady === true AND
  // inst.socket === sock — ensures we are still on the same socket, not a
  // reconnected one). If the socket closes before we get a chance to call
  // requestPairingCode, we bail out WITHOUT clearing inst.pairRequest so that
  // the next reconnected socket's watcher can pick it up.
  ;(async () => {
    // Wait for first connection.update with connection === 'connecting' (max 35 s)
    const readyDeadline = Date.now() + 35000;
    while (!inst.socketReady && !inst.destroyed && inst.socket === sock && Date.now() < readyDeadline) {
      await new Promise(r => setTimeout(r, 300));
    }
    // If destroyed, or this socket was replaced by a reconnect, exit quietly.
    // Do NOT clear inst.pairRequest — the new socket's watcher will handle it.
    if (inst.destroyed || inst.socket !== sock) return;

    const pairDeadline = Date.now() + 28000;
    while (Date.now() < pairDeadline) {
      if (inst.destroyed || inst.connected) break;
      // If this socket was replaced, exit without touching pairRequest
      if (inst.socket !== sock) return;

      if (inst.pairRequest && !state.creds?.registered) {
        const req = inst.pairRequest;
        // Do NOT clear inst.pairRequest yet — only clear after we know we will
        // handle it (prevents a reconnect race where both watchers try to claim it)
        if (!req.phone) {
          inst.pairRequest = null;
          req.reject(new Error('Pairing phone number is empty'));
          break;
        }
        try {
          // Small delay to let the WS handshake settle
          await new Promise(r => setTimeout(r, 800));
          // Check again: socket may have died during the 800 ms wait
          if (inst.socket !== sock || inst.destroyed) return;
          inst.pairRequest = null;
          const code = await sock.requestPairingCode(req.phone);
          if (!code) throw new Error('Baileys returned an empty pairing code');
          _log(`🔑 Pairing code for +${req.phone}: ${code}`);
          req.resolve(code);
        } catch (e) {
          console.error('[Pair]', e.message);
          // Only clear pairRequest if this socket is still active; otherwise
          // let the new socket's watcher retry.
          if (inst.socket === sock) inst.pairRequest = null;
          req.reject(e);
        }
        break;
      }
      await new Promise(r => setTimeout(r, 300));
    }
    // Reject leftover request only if this is still the active socket
    if (inst.pairRequest && inst.socket === sock) {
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
      // Always store the latest QR and timestamp it.
      // WhatsApp QR codes expire in ~20 s — the /api/qr endpoint exposes
      // qrAt so clients can detect staleness and re-poll.
      inst.qr   = update.qr;
      inst.qrAt = Date.now();
    }

    if (connection === 'open' || update.isNewLogin) {
      inst.qr = null;
    }

    // Only mark the socket as ready when the WS connection is actually alive.
    // Setting socketReady on 'close' unblocks the pairing watcher while the
    // socket is dead, which causes requestPairingCode to fail with "Connection
    // Closed". We only unblock the watcher on 'connecting' or 'open'.
    if (!inst.socketReady && (connection === 'connecting' || connection === 'open')) {
      inst.socketReady = true;
    }

    if (connection === 'open') {
      inst.attempt   = 0;
      inst.connected = true;
      inst.number    = sock.user?.id?.split(':')[0] || null;
      _log(`✅ Bot online: +${inst.number || inst.phone}`);
      handler.startAutoProtectTickers(sock);

      // ── Notify owner that this session is now live ────────────────────────
      // Deferred by 4 s so the socket is fully settled before we write to it.
      // Awaiting sendMessage directly inside the 'connection.update' handler
      // can stall the event loop and cause an immediate disconnect.
      setTimeout(async function() {
        try {
          if (inst.destroyed || !inst.connected) return;
          const ownerNum = [].concat(config.ownerNumber)[0];
          if (!ownerNum) return;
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
        } catch (notifyErr) {
          console.error('[SessionManager] owner notification failed:', notifyErr.message);
        }
      }, 4000);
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

// ── Start a temporary QR session (no phone number required) ──────────────────
// Used by the /api/qr endpoint when no phone is provided.
// The session is keyed by a random token so multiple users can scan at once.
// Once the bot connects (creds.registered), the real phone number is stored
// and the temp key is remapped to the real phone.
const _qrSessions = new Map(); // token → inst

function startQRSession() {
  const token = 'qr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  // Reuse a temp session dir
  const sessionDir = _sessionDir(token);
  if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

  const inst = {
    phone:       token,
    sessionDir,
    connected:   false,
    socketReady: false,
    number:      null,
    socket:      null,
    pairRequest: null,
    qr:          null,
    qrAt:        null,
    startedAt:   Date.now(),
    attempt:     0,
    destroyed:   false,
  };
  _bots.set(token, inst);
  _qrSessions.set(token, inst);
  _connectSocket(inst);
  return { token, inst };
}

function getQRSession(token) {
  return _qrSessions.get(token) || null;
}

module.exports = {
  bootSavedSessions,
  startBotForPhone,
  startQRSession,
  getQRSession,
  destroySession,
  getBot,
  getAllBots,
  getPublicSnapshot,
  getAdminSnapshot,
  maskPhone,
  SESSIONS_ROOT,
};

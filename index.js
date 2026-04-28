/**
 * ⚡ NovaSpark Mini — Main Entry Point
 *
 * Startup flow:
 *   1. Web server starts immediately (Render health checks need it)
 *   2. If SESSION_ID env var is set → decode creds.json → connect bot
 *   3. If NO SESSION_ID → bot waits; user visits /pair to generate one
 *   4. On disconnect → auto-reconnect with exponential back-off
 *   5. On 401 (session expired) → wipe creds, re-decode SESSION_ID, retry
 *
 * By Dev-Ntando
 */
'use strict';

// ── Silence Baileys crypto noise ──────────────────────────────────────────────
process.env.PUPPETEER_SKIP_DOWNLOAD          = 'true';
process.env.PUPPETEER_SKIP_CHROMIUM_DOWNLOAD = 'true';

const SUPPRESS = ['sessionentry','prekey','ratchet','_chains','signal protocol',
                  'chainkey','currentratchet','registrationid','closing session',
                  'basekeypair','remoteid','pendingprekey','ephemeralkeypair',
                  'rootkey','indexinfo'];
const orig = { log: console.log, error: console.error, warn: console.warn };
const hide = (...a) => a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ').toLowerCase()
                        .match(new RegExp(SUPPRESS.join('|')));
console.log   = (...a) => { if (!hide(...a)) orig.log(...a); };
console.error = (...a) => { if (!hide(...a)) orig.error(...a); };
console.warn  = (...a) => { if (!hide(...a)) orig.warn(...a); };

const pino   = require('pino');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const path    = require('path');
const fs      = require('fs');
const config  = require('./config');
const handler = require('./handler');
const { decodeSession, clearSession } = require('./utils/session');
const { startServer } = require('./server');
const welcomeMod = require('./commands/group/welcome');

// ─────────────────────────────────────────────────────────────────────────────
// Banner
// ─────────────────────────────────────────────────────────────────────────────
function printBanner() {
  orig.log([
    '',
    '╔══════════════════════════════════════════╗',
    '  ⚡  N O V A S P A R K   M I N I   v' + config.botVersion,
    '     WhatsApp MD Bot · By Dev-Ntando',
    '╚══════════════════════════════════════════╝',
    '',
    `   🤖  Bot    : ${config.botName}`,
    `   ⚡  Prefix : ${config.prefix}`,
    `   👑  Owner  : ${Array.isArray(config.ownerNumber) ? config.ownerNumber.join(', ') : config.ownerNumber}`,
    '',
    '   ⏳ Initialising...',
    '',
  ].join('\n'));
}

function printOnline(sock) {
  const num = sock.user?.id?.split(':')[0] || '?';
  orig.log([
    '',
    '╔══════════════════════════════════════════╗',
    '  ✅  N O V A S P A R K   O N L I N E !',
    '╚══════════════════════════════════════════╝',
    '',
    `   🤖  Bot    : ${config.botName}`,
    `   📱  Number : +${num}`,
    `   ⚡  Prefix : ${config.prefix}`,
    `   👑  Owner  : ${Array.isArray(config.ownerNumber) ? config.ownerNumber.join(', ') : config.ownerNumber}`,
    '',
  ].join('\n'));
}

// ─────────────────────────────────────────────────────────────────────────────
// Bot startup
// ─────────────────────────────────────────────────────────────────────────────
let attempt = 0;

async function startBot() {
  const sessionDir = path.resolve(config.sessionDir);
  if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

  // ── Decode SESSION_ID → creds.json on every cold start (Render wipes disk) ──
  if (config.sessionID) {
    const ok = decodeSession(config.sessionID, sessionDir);
    if (ok)  orig.log('✅ Session loaded from SESSION_ID env var.');
    else     orig.warn('⚠️  SESSION_ID decode failed — falling back to QR/pairing.');
  } else {
    orig.log('ℹ️  No SESSION_ID set. Visit /pair to generate one, then add it as an env var.');
  }

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version }          = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth:                state,
    logger:              pino({ level: 'silent' }),
    printQRInTerminal:   false,      // no QR in logs — use /pair instead
    keepAliveIntervalMs: 15_000,
    connectTimeoutMs:    60_000,
    retryRequestDelayMs: 2_000,
    maxMsgRetryCount:    5,
    emitOwnEvents:       false,
    markOnlineonConnect: true,
    syncFullHistory:     false,
  });

  // ── Expose socket globally for /api/status ────────────────────────────────
  global.BOT_SOCKET = sock;

  // ── Persist credentials ───────────────────────────────────────────────────
  sock.ev.on('creds.update', saveCreds);

  // ── Connection lifecycle ──────────────────────────────────────────────────
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {

    // QR fallback — only if session is totally missing (should not happen on Render)
    if (qr && !config.sessionID) {
      orig.log('📱 No SESSION_ID set. Visit /pair for a web pairing UI instead of scanning QR.');
    }

    if (connection === 'open') {
      attempt = 0; // reset back-off
      global.BOT_CONNECTED = true;
      global.BOT_NUMBER    = sock.user?.id?.split(':')[0] || null;
      printOnline(sock);
    }

    if (connection === 'close') {
      global.BOT_CONNECTED = false;
      const code = lastDisconnect?.error?.output?.statusCode;

      // ── 401: Session revoked / expired ────────────────────────────────────
      if (code === DisconnectReason.loggedOut) {
        orig.log('\n🔴 Session closed (401 - logged out).');
        clearSession(sessionDir);

        if (config.sessionID) {
          orig.log('🔄 Re-decoding SESSION_ID and reconnecting in 8 s...');
          attempt = 0;
          setTimeout(startBot, 8000);
        } else {
          orig.log('⚠️  No SESSION_ID — cannot auto-recover. Visit /pair to generate a new session.');
        }
        return;
      }

      // ── 515: Restart required (normal after pairing) ──────────────────────
      if (code === DisconnectReason.restartRequired) {
        orig.log('🔄 Restart required (515). Reconnecting in 3 s...');
        setTimeout(startBot, 3000);
        return;
      }

      // ── All other codes: exponential back-off ─────────────────────────────
      attempt++;
      const wait = Math.min(5000 * attempt, 60000); // cap at 60 s
      orig.log(`\n🔴 Disconnected (code ${code ?? 'unknown'}). Reconnecting in ${wait / 1000}s... (attempt ${attempt})`);
      setTimeout(startBot, wait);
    }
  });

  // ── Incoming messages ─────────────────────────────────────────────────────
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      if (!msg.message) continue;

      // Drop pure fromMe messages (bot's own sends) — except owner commands
      if (msg.key.fromMe) {
        const botNum   = sock.user?.id?.split(':')[0].split('@')[0] || '';
        const owners   = (Array.isArray(config.ownerNumber) ? config.ownerNumber : [config.ownerNumber])
                          .map(n => String(n).replace(/\D/g, ''));
        const prefix   = config.prefix;
        const body     =
          msg.message?.conversation ||
          msg.message?.extendedTextMessage?.text || '';
        const isCmd    = body.trim().startsWith(prefix);
        const botIsOwn = owners.includes(botNum.replace(/\D/g, ''));
        if (!(isCmd && botIsOwn)) continue;
      }

      try { await handler(sock, msg); } catch (e) {
        orig.error('[Handler]', e.message);
      }
    }
  });

  // ── Group participant events (welcome/goodbye) ────────────────────────────
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    if (action === 'add')    await welcomeMod.onJoin(sock, id, participants).catch(() => {});
    if (action === 'remove') await welcomeMod.onLeave(sock, id, participants).catch(() => {});
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Boot sequence
// ─────────────────────────────────────────────────────────────────────────────
printBanner();
startServer();      // web server first (Render needs port open quickly)
startBot().catch(e => {
  orig.error('[Boot] Fatal error:', e);
  process.exit(1);
});

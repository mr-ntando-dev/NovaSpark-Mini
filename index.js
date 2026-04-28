/**
 * ⚡ NovaSpark Mini — Main Entry Point
 *
 * Pairing flow:
 *  1. Web server starts (Render needs port open immediately).
 *  2. Bot socket is created. If creds.json exists → connects straight away.
 *  3. If NO creds → user visits /pair, enters phone number, gets 8-digit code.
 *  4. User enters code in WhatsApp → creds.update fires on THIS socket →
 *     saveCreds writes creds.json → connection becomes "open" → bot is online.
 *     Zero manual session copying. Zero restart needed.
 *  5. Disconnect → exponential back-off auto-reconnect.
 *  6. 401 (session revoked) → clear creds → restart socket → back to step 2/3.
 *
 * SESSION_ID env var is OPTIONAL (only for migrating an existing session).
 * By Dev-Ntando
 */
'use strict';

process.env.PUPPETEER_SKIP_DOWNLOAD          = 'true';
process.env.PUPPETEER_SKIP_CHROMIUM_DOWNLOAD = 'true';

// ── Suppress Baileys crypto noise ─────────────────────────────────────────────
const SUPPRESS = [
  'sessionentry','prekey','ratchet','_chains','signal protocol',
  'chainkey','currentratchet','registrationid','closing session',
  'basekeypair','remoteid','pendingprekey','ephemeralkeypair',
  'rootkey','indexinfo',
];
const _orig = { log: console.log, error: console.error, warn: console.warn };
const _hide  = (...a) => a.map(x => typeof x==='string'?x:JSON.stringify(x)).join(' ')
                           .toLowerCase().match(new RegExp(SUPPRESS.join('|')));
console.log   = (...a) => { if (!_hide(...a)) _orig.log(...a); };
console.error = (...a) => { if (!_hide(...a)) _orig.error(...a); };
console.warn  = (...a) => { if (!_hide(...a)) _orig.warn(...a); };

const pino   = require('pino');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const fs      = require('fs');
const path    = require('path');
const config  = require('./config');
const handler = require('./handler');
const { decodeSession, clearSession } = require('./utils/session');
const welcomeMod = require('./commands/group/welcome');

// ── Shared state (read/written by server.js) ──────────────────────────────────
const botState = {
  connected:   false,
  number:      null,
  socket:      null,
  // Set by server.js when user submits their phone at /pair
  // Shape: { phone: string, resolve: fn(code), reject: fn(err) }
  pairRequest: null,
};
module.exports.botState = botState;

// ─────────────────────────────────────────────────────────────────────────────
function printBanner() {
  _orig.log([
    '',
    '╔══════════════════════════════════════════╗',
    '  ⚡  N O V A S P A R K   M I N I   v' + config.botVersion,
    '     WhatsApp MD Bot · By Dev-Ntando',
    '╚══════════════════════════════════════════╝',
    '',
    `   🤖  Bot    : ${config.botName}`,
    `   ⚡  Prefix : ${config.prefix}`,
    `   👑  Owner  : ${[].concat(config.ownerNumber).join(', ')}`,
    '',
    '   ⏳ Starting up...',
    '',
  ].join('\n'));
}

function printOnline(num) {
  _orig.log([
    '',
    '╔══════════════════════════════════════════╗',
    '  ✅  N O V A S P A R K   O N L I N E !',
    '╚══════════════════════════════════════════╝',
    '',
    `   📱  Number : +${num}`,
    `   ⚡  Prefix : ${config.prefix}`,
    '',
  ].join('\n'));
}

// ─────────────────────────────────────────────────────────────────────────────
// Bot core — one socket for everything (pairing + running)
// ─────────────────────────────────────────────────────────────────────────────
let _attempt = 0;

async function startBot() {
  const sessionDir = path.resolve(config.sessionDir);
  if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

  // Optional: pre-seed creds from SESSION_ID env var (migration use-case only)
  if (config.sessionID) {
    const ok = decodeSession(config.sessionID, sessionDir);
    _orig.log(ok
      ? '✅ Creds pre-seeded from SESSION_ID env var.'
      : '⚠️  SESSION_ID decode failed — will pair fresh.');
  }

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version }          = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth:                state,
    logger:              pino({ level: 'silent' }),
    printQRInTerminal:   false,
    keepAliveIntervalMs: 15_000,
    connectTimeoutMs:    60_000,
    retryRequestDelayMs: 2_000,
    maxMsgRetryCount:    5,
    emitOwnEvents:       false,
    markOnlineonConnect: true,
    syncFullHistory:     false,
  });

  // Expose socket so server.js can call sock.requestPairingCode()
  botState.socket = sock;

  // ── Persist creds on every update — this is what keeps the bot alive ───────
  sock.ev.on('creds.update', saveCreds);

  // ── Connection events ─────────────────────────────────────────────────────
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {

    // ── If a /pair request is waiting, send the pairing code now ─────────────
    // We only do this when NOT already registered (no creds yet).
    if (botState.pairRequest && !state.creds?.registered) {
      const req = botState.pairRequest;
      botState.pairRequest = null; // clear immediately to avoid double-request
      try {
        await new Promise(r => setTimeout(r, 1500)); // let socket stabilise
        const code = await sock.requestPairingCode(req.phone);
        _orig.log(`🔑 Pairing code for +${req.phone}: ${code}`);
        req.resolve(code);
      } catch (e) {
        _orig.error('[Pair] requestPairingCode failed:', e.message);
        req.reject(e);
      }
    }

    if (qr) {
      _orig.log('📱 QR generated — visit /pair for browser pairing instead.');
    }

    if (connection === 'open') {
      _attempt = 0;
      botState.connected = true;
      botState.number    = sock.user?.id?.split(':')[0] || null;
      printOnline(botState.number || '?');
    }

    if (connection === 'close') {
      botState.connected = false;
      botState.socket    = null;
      const code = lastDisconnect?.error?.output?.statusCode;

      // 401 — session revoked (WhatsApp logged out the device)
      if (code === DisconnectReason.loggedOut) {
        _orig.log('\n🔴 Session closed (401). Clearing creds, restarting in 3 s...');
        clearSession(sessionDir);
        _attempt = 0;
        setTimeout(startBot, 3000);
        return;
      }

      // 515 — normal restart required (happens right after successful pairing)
      if (code === DisconnectReason.restartRequired) {
        _orig.log('🔄 Restart required — reconnecting in 2 s...');
        setTimeout(startBot, 2000);
        return;
      }

      // Everything else — back-off and retry
      _attempt++;
      const wait = Math.min(5000 * _attempt, 60000);
      _orig.log(`🔴 Disconnected (code ${code ?? 'unknown'}). Retry in ${wait / 1000}s (attempt ${_attempt})`);
      setTimeout(startBot, wait);
    }
  });

  // ── Messages ──────────────────────────────────────────────────────────────
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      if (!msg.message) continue;
      if (msg.key.fromMe) {
        const botNum = sock.user?.id?.split(':')[0].split('@')[0] || '';
        const owners = [].concat(config.ownerNumber).map(n => String(n).replace(/\D/g, ''));
        const body   = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
        if (!(body.trim().startsWith(config.prefix) && owners.includes(botNum.replace(/\D/g, '')))) continue;
      }
      try { await handler(sock, msg); }
      catch (e) { _orig.error('[Handler]', e.message); }
    }
  });

  // ── Group events ──────────────────────────────────────────────────────────
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    if (action === 'add')    await welcomeMod.onJoin(sock, id, participants).catch(() => {});
    if (action === 'remove') await welcomeMod.onLeave(sock, id, participants).catch(() => {});
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Boot
// ─────────────────────────────────────────────────────────────────────────────
printBanner();

// Web server FIRST — Render marks the deploy failed if the port isn't open fast
const { startServer } = require('./server');
startServer();

startBot().catch(e => {
  _orig.error('[Boot] Fatal:', e.message);
  process.exit(1);
});

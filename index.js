/**
 * ⚡ NovaSpark Mini v2.0.0 — Main Entry Point
 *
 * Auto-features:
 *  - Auto-read, auto-typing, auto-react ⚡
 *  - Auto-status view (silently views all statuses)
 *  - Auto-welcome & auto-goodbye on join/leave
 *  - Auto-promote/demote notifications in group
 *  - Anti-spam flood detection
 *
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
const _hide  = function() {
  var a = Array.prototype.slice.call(arguments);
  return a.map(function(x) { return typeof x === 'string' ? x : JSON.stringify(x); }).join(' ')
    .toLowerCase().match(new RegExp(SUPPRESS.join('|')));
};
console.log   = function() { if (!_hide.apply(null, arguments)) _orig.log.apply(_orig, arguments); };
console.error = function() { if (!_hide.apply(null, arguments)) _orig.error.apply(_orig, arguments); };
console.warn  = function() { if (!_hide.apply(null, arguments)) _orig.warn.apply(_orig, arguments); };

const pino   = require('pino');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const fs         = require('fs');
const path       = require('path');
const config     = require('./config');
const handler    = require('./handler');
const antiban    = require('./utils/antiban');
const { decodeSession, clearSession } = require('./utils/session');
const welcomeMod = require('./commands/group/welcome');
const autoProtect = require('./utils/autoprotect');

// ── Shared state (read/written by server.js) ──────────────────────────────────
const botState = {
  connected:   false,
  socketReady: false,   // true once the first connection.update fires
  number:      null,
  socket:      null,
  pairRequest: null,
  qr:          null,    // latest raw QR string from connection.update
};
module.exports.botState = botState;
module.exports.startBot = startBot;

// ─────────────────────────────────────────────────────────────────────────────
function printBanner() {
  _orig.log([
    '',
    '╔════════════════════════════════════════════╗',
    '  ⚡  N O V A S P A R K   M I N I   v' + config.botVersion,
    '     WhatsApp MD Bot · By Dev-Ntando',
    '╚════════════════════════════════════════════╝',
    '',
    '   🤖  Bot     : ' + config.botName,
    '   ⚡  Prefix  : ' + config.prefix,
    '   👑  Owner   : ' + [].concat(config.ownerNumber).join(', '),
    '   📖  Auto-Read    : ' + config.autoRead,
    '   ⌨️   Auto-Typing  : ' + config.autoTyping,
    '   ⚡  Auto-React   : ' + config.autoReact,
    '   👁️   Status View  : ' + config.autoStatusView,
    '   🛡️   Anti-Spam    : ' + config.antiSpam,
    '',
    '   ⏳ Starting up...',
    '',
  ].join('\n'));
}

function printOnline(num) {
  _orig.log([
    '',
    '╔════════════════════════════════════════════╗',
    '  ✅  N O V A S P A R K   O N L I N E !',
    '╚════════════════════════════════════════════╝',
    '',
    '   📱  Number : +' + num,
    '   ⚡  Prefix : ' + config.prefix,
    '',
  ].join('\n'));
}

// ─────────────────────────────────────────────────────────────────────────────
var _attempt = 0;

async function startBot() {
  const sessionDir = path.resolve(config.sessionDir);
  if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

  if (config.sessionID) {
    const ok = decodeSession(config.sessionID, sessionDir);
    _orig.log(ok
      ? '✅ Creds pre-seeded from SESSION_ID env var.'
      : '⚠️  SESSION_ID decode failed — will pair fresh.');
  }

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version }          = await fetchLatestBaileysVersion();

  // ── Anti-ban: merge realistic socket fingerprint options ─────────────────────
  const sock = makeWASocket({
    version,
    auth:              state,
    logger:            pino({ level: 'silent' }),
    printQRInTerminal: false,
    generateHighQualityLinkPreview: true,
    ...antiban.socketOptions(),  // browser tag, keep-alive, retries, timeouts
  });

  botState.socket      = sock;
  botState.socketReady = false;  // will flip true on first connection.update
  botState.qr          = null;   // clear stale QR on reconnect
  sock.ev.on('creds.update', saveCreds);

  // ── Connection events ─────────────────────────────────────────────────────
  sock.ev.on('connection.update', async function(update) {
    var connection    = update.connection;
    var lastDisconnect = update.lastDisconnect;

    // Capture QR for the web UI
    if (update.qr) {
      botState.qr = update.qr;
      _orig.log('📱 QR code ready — scan at /pair');
    }

    // Clear QR once connected or registering
    if (connection === 'open' || update.isNewLogin) {
      botState.qr = null;
    }

    // Mark socket as ready on the very first event (connecting or open)
    if (!botState.socketReady) botState.socketReady = true;

    if (botState.pairRequest && !state.creds?.registered) {
      const req = botState.pairRequest;
      botState.pairRequest = null;
      try {
        await new Promise(function(r) { setTimeout(r, 1500); });
        const code = await sock.requestPairingCode(req.phone);
        _orig.log('🔑 Pairing code for +' + req.phone + ': ' + code);
        req.resolve(code);
      } catch (e) {
        _orig.error('[Pair] requestPairingCode failed:', e.message);
        req.reject(e);
      }
    }

    if (connection === 'open') {
      _attempt = 0;
      botState.connected = true;
      botState.number    = sock.user?.id?.split(':')[0] || null;
      printOnline(botState.number || '?');

      // ── Start Auto-Protect background tickers ────────────────────────────
      handler.startAutoProtectTickers(sock);
    }

    if (connection === 'close') {
      botState.connected   = false;
      botState.socket      = null;
      botState.socketReady = false;
      const code = lastDisconnect?.error?.output?.statusCode;

      if (code === DisconnectReason.loggedOut) {
        _orig.log('\n🔴 Session closed (401). Clearing creds, restarting in 3 s...');
        clearSession(sessionDir);
        _attempt = 0;
        setTimeout(startBot, 3000);
        return;
      }
      if (code === DisconnectReason.restartRequired) {
        _orig.log('🔄 Restart required — reconnecting in 2 s...');
        setTimeout(startBot, 2000);
        return;
      }
      _attempt++;
      const wait = antiban.reconnectDelay(_attempt);
      _orig.log('🔴 Disconnected (code ' + (code || 'unknown') + '). Retry in ' + (wait / 1000).toFixed(1) + 's (attempt ' + _attempt + ')');
      setTimeout(startBot, wait);
    }
  });

  // ── Messages ───────────────────────────────────────────────────────────────
  sock.ev.on('messages.upsert', async function(obj) {
    var messages = obj.messages;
    var type     = obj.type;
    if (type !== 'notify') return;

    for (const msg of messages) {
      // ── Anti-Delete: intercept message revoke/delete notifications ───────────
      if (msg.message?.protocolMessage?.type === 0 /* REVOKE */) {
        const deletedKey = msg.message.protocolMessage.key;
        if (deletedKey) {
          await handler.deletedMessageHandler(sock, deletedKey).catch(function() {});
        }
        continue;
      }

      if (!msg.message) continue;

      // ── Auto-status view ────────────────────────────────────────────────────
      if (config.autoStatusView && msg.key.remoteJid === 'status@broadcast') {
        try { await sock.readMessages([msg.key]); } catch {}
        continue;
      }

      // Skip own non-owner messages
      if (msg.key.fromMe) {
        const botNum = sock.user?.id?.split(':')[0].split('@')[0] || '';
        const owners = [].concat(config.ownerNumber).map(function(n) { return String(n).replace(/\D/g, ''); });
        const body   = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
        if (!(body.trim().startsWith(config.prefix) && owners.includes(botNum.replace(/\D/g, '')))) continue;
      }

      try { await handler(sock, msg); }
      catch (e) { _orig.error('[Handler]', e.message); }
    }
  });

  // ── Group participant events ───────────────────────────────────────────────
  sock.ev.on('group-participants.update', async function(obj) {
    var id           = obj.id;
    var participants = obj.participants;
    var action       = obj.action;

    // Welcome / Goodbye
    if (action === 'add') {
      await welcomeMod.onJoin(sock, id, participants).catch(function() {});
    }
    if (action === 'remove') {
      await welcomeMod.onLeave(sock, id, participants).catch(function() {});
    }

    // ── Auto-Protect: Anti-Raid, Member Veto, Anti-Fake ─────────────────────
    await handler.groupEventHandler(sock, obj).catch(function() {});


    // ── Auto-notify: Promoted to admin ─────────────────────────────────────
    if (action === 'promote') {
      for (const jid of participants) {
        const num = jid.split('@')[0];
        await sock.sendMessage(id, {
          text: [
            '╔══════════════════════════════════╗',
            '║  ⬆️  A D M I N   U P D A T E    ║',
            '╚══════════════════════════════════╝',
            '',
            '🎉 Congratulations @' + num + '!',
            'You have been *promoted to admin*. 👮',
            '',
            '_Use your powers wisely. ⚡_',
          ].join('\n'),
          mentions: [jid],
        }).catch(function() {});
      }
    }

    // ── Auto-notify: Demoted from admin ────────────────────────────────────
    if (action === 'demote') {
      for (const jid of participants) {
        const num = jid.split('@')[0];
        await sock.sendMessage(id, {
          text: [
            '╔══════════════════════════════════╗',
            '║  ⬇️  A D M I N   U P D A T E    ║',
            '╚══════════════════════════════════╝',
            '',
            '📉 @' + num + ' has been *removed from admin*.',
          ].join('\n'),
          mentions: [jid],
        }).catch(function() {});
      }
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
printBanner();

const { startServer } = require('./server');
startServer();

startBot().catch(function(e) {
  _orig.error('[Boot] Fatal:', e.message);
  process.exit(1);
});

/**
 * ⚡ NovaSpark Mini — WhatsApp Pair Command
 *
 * Lets the owner pair a new number directly from WhatsApp chat.
 *
 * Usage (owner DM only):
 *   .pair <phone>          — Request a pairing code for <phone> (no +)
 *   .pair status           — Show pairing server URL and connected sessions
 *   .pair reset            — Ask admin to delete a stale session
 *
 * How it works:
 *   1. Owner sends  .pair 263712345678
 *   2. Bot calls POST /api/pair on the local server (same process).
 *   3. Server spawns a Baileys session for that phone and returns an 8-digit code.
 *   4. Owner enters the code in WhatsApp → Linked Devices.
 *
 * By Dev-Ntando / NovaSpark Mini
 */
'use strict';

const config         = require('../../config');
const sessionManager = require('../../sessionManager');

// ── Direct sessionManager helpers (no HTTP loopback — avoids port binding
//    issues on Render, Railway, Heroku and other cloud platforms) ──────────────

async function smPair(phone) {
  let inst = sessionManager.getBot(phone);

  if (inst && inst.connected)
    return { status: 409, body: { error: 'This number is already connected and running!' } };

  if (!inst || inst.destroyed) {
    inst = await sessionManager.startBotForPhone(phone);
  }

  // Wait up to 40 s for the socket to reach 'connecting' state
  if (!inst.socketReady && !inst.connected) {
    const deadline = Date.now() + 40000;
    await new Promise(resolve => {
      const tick = setInterval(() => {
        if (inst.socketReady || inst.connected || Date.now() > deadline) { clearInterval(tick); resolve(); }
      }, 400);
    });
  }

  if (inst.connected)
    return { status: 409, body: { error: 'This number is already connected and running!' } };

  if (!inst.socket || (!inst.socketReady && !inst.connected))
    return { status: 503, body: { error: 'WhatsApp connection timed out. Please try again in a few seconds.' } };

  if (inst.pairRequest)
    return { status: 429, body: { error: 'A pairing request is already in progress for this number. Please wait.' } };

  try {
    const code = await new Promise((resolve, reject) => {
      inst.pairRequest = { phone, resolve, reject };
      setTimeout(() => {
        if (inst.pairRequest) {
          inst.pairRequest = null;
          reject(new Error('Pairing code request timed out. Please try again.'));
        }
      }, 65000);
    });
    if (!code) throw new Error('Empty code returned — socket may already be registered.');
    return { status: 200, body: { code } };
  } catch (e) {
    if (inst.pairRequest) inst.pairRequest = null;
    const msg = e.message || '';
    if (msg.includes('registered') || msg.includes('already') || msg.includes('state')) {
      return { status: 409, body: { error: 'Session already linked. Ask an admin to delete the session if you want to re-pair.' } };
    }
    if (msg.toLowerCase().includes('connection') || msg.toLowerCase().includes('closed') || msg.toLowerCase().includes('timeout')) {
      return { status: 503, body: { error: 'WhatsApp dropped the connection before the pairing code could be generated. Please try again.' } };
    }
    return { status: 500, body: { error: 'Failed to generate pairing code: ' + msg } };
  }
}

async function smStatus() {
  const all       = sessionManager.getAllBots();
  const snapshot  = sessionManager.getPublicSnapshot ? sessionManager.getPublicSnapshot() : all;
  return {
    status: 200,
    body: {
      bot:      config.botName,
      version:  config.botVersion,
      uptime:   Math.floor(process.uptime()),
      sessions: snapshot,
    },
  };
}

// ── Format pairing code as XXXX-XXXX ─────────────────────────────────────────
function fmtCode(code) {
  const c = String(code).replace(/[^A-Z0-9]/gi, '').toUpperCase();
  return c.length >= 8 ? `${c.slice(0, 4)}-${c.slice(4, 8)}` : c;
}

// ── Main ─────────────────────────────────────────────────────────────────────
module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  const P   = config.prefix;

  // Owner-only
  if (!ctx.isOwner) {
    return sock.sendMessage(jid, {
      text: `❌ *Owner only command.*\n_⚡ NovaSpark Mini_`,
    }, { quoted: msg });
  }

  // DM only — pairing from groups is noisy and insecure
  if (jid.endsWith('@g.us')) {
    return sock.sendMessage(jid, {
      text: `⚠️ *Please use this command in a private (DM) chat for security.*\n_⚡ NovaSpark Mini_`,
    }, { quoted: msg });
  }

  const sub = (args[0] || '').toLowerCase();

  // ── .pair status ──────────────────────────────────────────────────────────
  if (sub === 'status' || sub === 'info') {
    let statusText;
    try {
      const r  = await smStatus();
      const d  = r.body;
      const sessions = (d.sessions || []);
      const connected = sessions.filter(s => s.connected).length;
      const lines = [
        `╔══════════════════════════════════╗`,
        `║  🔗  P A I R   S T A T U S     ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `🤖 *Bot:* ${d.bot || config.botName}`,
        `📦 *Version:* v${d.version || config.botVersion}`,
        `⏱️  *Uptime:* ${Math.floor((d.uptime || 0) / 3600)}h ${Math.floor(((d.uptime || 0) % 3600) / 60)}m`,
        `📱 *Active Sessions:* ${connected} / ${sessions.length}`,
        ``,
        `🌐 *Pairing Web UI:*`,
        `   novasparknodes.gleeze.com/pair`,
        ``,
        `💡 _Send_ \`${P}pair <phone>\` _to pair a new number._`,
        `_⚡ NovaSpark Mini_`,
      ];
      statusText = lines.join('\n');
    } catch (e) {
      statusText = `⚠️ Could not fetch status: ${e.message}\n_⚡ NovaSpark Mini_`;
    }
    return sock.sendMessage(jid, { text: statusText }, { quoted: msg });
  }

  // ── .pair (no args) — show help ──────────────────────────────────────────
  if (!args[0] || sub === 'help') {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🔗  P A I R   C O M M A N D   ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `Pair a WhatsApp number to NovaSpark Mini without opening the web UI.`,
        ``,
        `📌 *Usage:*`,
        `  ${P}pair <phone>`,
        `  ${P}pair status`,
        ``,
        `📱 *Examples:*`,
        `  \`${P}pair 263786831091\``,
        `  \`${P}pair 27821234567\``,
        `  \`${P}pair 447911123456\``,
        ``,
        `⚠️  _No leading + · Country code required_`,
        ``,
        `🌐 _Or visit:_ novasparknodes.gleeze.com/pair`,
        `_⚡ NovaSpark Mini_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── .pair <phone> — request pairing code ─────────────────────────────────
  const phone = args[0].replace(/\D/g, '');
  if (!phone || phone.length < 7) {
    return sock.sendMessage(jid, {
      text: `❌ *Invalid phone number.*\nFormat: country code + number, no +\n_Example: \`${P}pair 263786831091\`_\n_⚡ NovaSpark Mini_`,
    }, { quoted: msg });
  }

  // Send "working" reaction
  try { await sock.sendMessage(jid, { react: { text: '⏳', key: msg.key } }); } catch {}

  // Notify the user we're requesting the code
  await sock.sendMessage(jid, {
    text: [
      `⏳ *Requesting pairing code for:*`,
      `   📱 +${phone}`,
      ``,
      `_This may take up to 60 seconds on first pair…_`,
      `_⚡ NovaSpark Mini_`,
    ].join('\n'),
  }, { quoted: msg });

  try {
    const r = await smPair(phone);

    // ── Already connected ──────────────────────────────────────────────────
    if (r.status === 409) {
      try { await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } }); } catch {}
      return sock.sendMessage(jid, {
        text: [
          `✅ *+${phone} is already connected and running!*`,
          ``,
          `_No action needed. The bot is live for this number._`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }

    // ── Error ──────────────────────────────────────────────────────────────
    if (r.status !== 200 || !r.body.code) {
      const errMsg = r.body?.error || 'Unknown error';
      try { await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }); } catch {}
      return sock.sendMessage(jid, {
        text: [
          `❌ *Pairing failed for +${phone}*`,
          ``,
          `⚠️ _${errMsg}_`,
          ``,
          `💡 *Try these steps:*`,
          `  1. Make sure the number is active on WhatsApp`,
          `  2. Wait 30 s then retry`,
          `  3. Visit the web UI: novasparknodes.gleeze.com/pair`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }

    // ── Success — send the code ────────────────────────────────────────────
    const code = fmtCode(r.body.code);
    try { await sock.sendMessage(jid, { react: { text: '🔑', key: msg.key } }); } catch {}

    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🔑  P A I R I N G   C O D E   ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `📱 *Number:* +${phone}`,
        ``,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `          *${code}*`,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        ``,
        `📋 *Steps to link:*`,
        `  1. Open WhatsApp on *+${phone}*`,
        `  2. Tap ⋮ → *Linked Devices*`,
        `  3. Tap *Link a Device*`,
        `  4. Tap *Link with phone number instead*`,
        `  5. Enter the code above`,
        ``,
        `⚠️ _Code expires in ~60 seconds_`,
        `⏰ _Bot will be live once linked_`,
        `_⚡ NovaSpark Mini_`,
      ].join('\n'),
    }, { quoted: msg });

  } catch (e) {
    try { await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }); } catch {}
    return sock.sendMessage(jid, {
      text: [
        `❌ *Pairing request failed*`,
        ``,
        `⚠️ _${e.message}_`,
        ``,
        `💡 _Check server logs or visit the web UI._`,
        `_⚡ NovaSpark Mini_`,
      ].join('\n'),
    }, { quoted: msg });
  }
};

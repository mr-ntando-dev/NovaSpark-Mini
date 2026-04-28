/**
 * ⚡ NovaSpark Mini v2.0.0 — Broadcast to All Groups
 * .broadcast / .bc <message>
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  if (!ctx.isOwner) return sock.sendMessage(jid, { text: `❌ *Owner only command.*` }, { quoted: msg });

  const text = args.join(' ').trim();
  if (!text) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  📢  B R O A D C A S T          ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `❓ *Usage:* \`${config.prefix}broadcast <message>\``,
        `         \`${config.prefix}bc <message>\``,
        ``,
        `_Sends your message to every group the bot is in._`,
      ].join('\n'),
    }, { quoted: msg });
  }

  await sock.sendMessage(jid, {
    text: `📢 _Starting broadcast..._`,
  }, { quoted: msg });

  let sent = 0, failed = 0;
  try {
    const chats  = await sock.groupFetchAllParticipating();
    const groups = Object.keys(chats);

    for (const gid of groups) {
      try {
        await sock.sendMessage(gid, {
          text: [
            `╔══════════════════════════════════╗`,
            `║  📢  B R O A D C A S T          ║`,
            `╚══════════════════════════════════╝`,
            ``,
            text,
            ``,
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
            `_⚡ ${config.botName} · From the owner_`,
          ].join('\n'),
        });
        sent++;
        await new Promise(r => setTimeout(r, 600)); // throttle to avoid ban
      } catch { failed++; }
    }
  } catch (e) {
    return sock.sendMessage(jid, {
      text: `❌ Broadcast failed: ${e.message}`,
    }, { quoted: msg });
  }

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  📢  B R O A D C A S T          ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `✅ *Broadcast complete!*`,
      ``,
      `📤 *Delivered:* ${sent} group${sent !== 1 ? 's' : ''}`,
      `❌ *Failed:*    ${failed}`,
    ].join('\n'),
  }, { quoted: msg });
};

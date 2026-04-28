/**
 * ⚡ NovaSpark Mini v2.0.0 — Kick Member
 * .kick @user
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) {
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.*` }, { quoted: msg });
  }

  const sender  = msg.key.participant || msg.key.remoteJid;
  const adminOk = await ctx.isAdmin(sender);
  if (!adminOk && !ctx.isOwner) {
    return sock.sendMessage(jid, { text: `❌ *Admins only.*` }, { quoted: msg });
  }

  const botIsAdmin = await ctx.isBotAdmin();
  if (!botIsAdmin) {
    return sock.sendMessage(jid, {
      text: `❌ *I need admin rights to kick members.*\nPlease make ${config.botName} a group admin first.`,
    }, { quoted: msg });
  }

  // Resolve mentioned participants
  const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  const targets   = mentioned.length ? mentioned : [];

  if (!targets.length) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🦵  K I C K   M E M B E R      ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `❓ *Usage:* \`${config.prefix}kick @user\``,
        ``,
        `_Tag the user you want to remove from the group._`,
        `_Bot must be a group admin._`,
      ].join('\n'),
    }, { quoted: msg });
  }

  let kicked = 0, failed = 0;
  for (const t of targets) {
    const isTargetAdmin = await ctx.isAdmin(t);
    if (isTargetAdmin) { failed++; continue; }
    try { await sock.groupParticipantsUpdate(jid, [t], 'remove'); kicked++; }
    catch { failed++; }
  }

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🦵  K I C K   M E M B E R      ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `✅ *Kicked:* ${kicked} member${kicked !== 1 ? 's' : ''}`,
      failed ? `❌ *Skipped (admin/error):* ${failed}` : '',
    ].filter(Boolean).join('\n'),
  }, { quoted: msg });
};

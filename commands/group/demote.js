/**
 * ⚡ NovaSpark Mini v2.0.0 — Demote Admin
 * .demote @user
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us'))
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.*` }, { quoted: msg });

  const sender  = msg.key.participant || msg.key.remoteJid;
  const adminOk = await ctx.isAdmin(sender);
  if (!adminOk && !ctx.isOwner)
    return sock.sendMessage(jid, { text: `❌ *Admins only.*` }, { quoted: msg });

  if (!await ctx.isBotAdmin())
    return sock.sendMessage(jid, {
      text: `❌ *I need admin rights to demote members.*`,
    }, { quoted: msg });

  const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  if (!mentioned.length)
    return sock.sendMessage(jid, {
      text: `❓ *Usage:* \`${config.prefix}demote @user\`\n_Tag the admin to remove their role._`,
    }, { quoted: msg });

  let ok = 0, fail = 0;
  for (const t of mentioned) {
    try { await sock.groupParticipantsUpdate(jid, [t], 'demote'); ok++; }
    catch { fail++; }
  }

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🔽  D E M O T E`,
      `╚══════════════════════════════════╝`, '',
      `✅ *Demoted:* ${ok} member${ok !== 1 ? 's' : ''}`,
      fail ? `❌ *Failed:* ${fail}` : '',
    ].filter(Boolean).join('\n'),
  }, { quoted: msg });
};

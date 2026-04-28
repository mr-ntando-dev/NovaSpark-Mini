/**
 * ⚡ NovaSpark Mini v2.0.0 — Tag All Members
 * .tagall [message]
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

  let meta;
  try { meta = await sock.groupMetadata(jid); }
  catch {
    return sock.sendMessage(jid, { text: `❌ Could not fetch group info.` }, { quoted: msg });
  }

  const participants = meta.participants.map(p => p.id);
  const customMsg    = args.join(' ').trim() || '📢 *Attention everyone!*';

  const tagLines = participants.map(p => `@${p.split('@')[0]}`);

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  📢  T A G   A L L              ║`,
      `╚══════════════════════════════════╝`,
      ``,
      customMsg,
      ``,
      `👥 *${participants.length} members tagged:*`,
      tagLines.join('  '),
    ].join('\n'),
    mentions: participants,
  }, { quoted: msg });
};

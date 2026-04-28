/**
 * ⚡ NovaSpark Mini v2.0.0 — Group Info
 * .groupinfo
 * By Dev-Ntando
 */
'use strict';
const { getGroup } = require('../../database');

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) {
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.*` }, { quoted: msg });
  }

  let meta;
  try { meta = await sock.groupMetadata(jid); }
  catch {
    return sock.sendMessage(jid, { text: `❌ Could not fetch group info.` }, { quoted: msg });
  }

  const gs       = getGroup(jid);
  const total    = meta.participants.length;
  const admins   = meta.participants.filter(p => p.admin).length;
  const members  = total - admins;
  const created  = meta.creation
    ? new Date(meta.creation * 1000).toLocaleDateString('en-ZA', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Unknown';
  const owner    = meta.owner ? meta.owner.split('@')[0] : 'Unknown';
  const restricted = meta.announce ? 'Admins Only' : 'All Members';

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  📊  G R O U P   I N F O        ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `📛 *Name:*       ${meta.subject}`,
      `👑 *Creator:*    @${owner}`,
      `📅 *Created:*    ${created}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `👥 *Members:*    ${total}`,
      `👮 *Admins:*     ${admins}`,
      `👤 *Regular:*    ${members}`,
      `🔒 *Send Msgs:*  ${restricted}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `🤖 *Bot Settings:*`,
      `  Anti-Link:  ${gs.antilink ? '✅ ON' : '🔴 OFF'}`,
      `  Anti-Word:  ${gs.antiword ? '✅ ON' : '🔴 OFF'}`,
      `  Welcome:    ${gs.welcome  ? '✅ ON' : '🔴 OFF'}`,
      `  Goodbye:    ${gs.goodbye  ? '✅ ON' : '🔴 OFF'}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      meta.desc ? `📝 *Desc:* ${meta.desc.slice(0, 120)}${meta.desc.length > 120 ? '...' : ''}` : ``,
      ``,
      `_⚡ NovaSpark Mini · Group Info_`,
    ].filter(l => l !== undefined).join('\n'),
    mentions: [meta.owner],
  }, { quoted: msg });
};

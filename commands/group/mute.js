/**
 * ⚡ NovaSpark Mini v2.0.0 — Mute / Unmute Group
 * .mute — only admins can send messages
 * .unmute — everyone can send messages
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
      text: `❌ *I need admin rights to mute/unmute the group.*`,
    }, { quoted: msg });
  }

  const isMuting = ctx.cmd === 'mute';
  const setting  = isMuting ? 'announcement' : 'not_announcement';

  try {
    await sock.groupSettingUpdate(jid, setting);
    await sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  ${isMuting ? '🔇  M U T E D' : '🔊  U N M U T E D'}                 ║`,
        `╚══════════════════════════════════╝`,
        ``,
        isMuting
          ? `🔇 *Group is now MUTED.*\nOnly admins can send messages.`
          : `🔊 *Group is now UNMUTED.*\nEveryone can send messages again.`,
        ``,
        `_Action by: @${sender.split('@')[0]}_`,
      ].join('\n'),
      mentions: [sender],
    }, { quoted: msg });
  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ Failed to ${isMuting ? 'mute' : 'unmute'} group.\n_${e.message}_`,
    }, { quoted: msg });
  }
};

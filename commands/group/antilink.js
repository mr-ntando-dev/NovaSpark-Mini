/**
 * ⚡ NovaSpark Mini v2.0.0 — Anti-Link
 * Auto-enforces on every group message. Admins are exempt.
 * By Dev-Ntando
 */
'use strict';
const { getGroup, setGroup } = require('../../database');
const config = require('../../config');

const LINK_REGEX = /https?:\/\/(?:chat\.whatsapp\.com|wa\.me)\/\S+/i;

async function enforce(sock, msg) {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return;

  const gs = getGroup(jid);
  if (!gs.antilink) return;

  const body =
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption || '';

  if (!LINK_REGEX.test(body)) return;

  const sender = msg.key.participant || msg.key.remoteJid;

  try {
    const meta   = await sock.groupMetadata(jid);
    const admins = meta.participants.filter(p => p.admin).map(p => p.id);
    if (admins.includes(sender)) return;
  } catch {}

  try { await sock.sendMessage(jid, { delete: msg.key }); } catch {}

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🔗  A N T I - L I N K          ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `⚠️ @${sender.split('@')[0]} — *WhatsApp group links are not allowed here!*`,
      `Your message has been removed.`,
      ``,
      `_Continued violations may result in removal from the group._`,
    ].join('\n'),
    mentions: [sender],
  });
}

/** .antilink on / off */
module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) {
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.* This command doesn't work in private chats.` }, { quoted: msg });
  }

  const sender   = msg.key.participant || msg.key.remoteJid;
  const adminOk  = await ctx.isAdmin(sender);
  if (!adminOk && !ctx.isOwner) {
    return sock.sendMessage(jid, { text: `❌ *Admins only.* You need to be a group admin to use this command.` }, { quoted: msg });
  }

  const toggle = args[0]?.toLowerCase();
  if (!['on', 'off'].includes(toggle)) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🔗  A N T I - L I N K          ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `❓ *Usage:* \`${config.prefix}antilink on\` or \`${config.prefix}antilink off\``,
        ``,
        `_Blocks WhatsApp group invite links in this group._`,
        `_Admins are always exempt._`,
      ].join('\n'),
    }, { quoted: msg });
  }

  setGroup(jid, { antilink: toggle === 'on' });

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🔗  A N T I - L I N K          ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `${toggle === 'on' ? '✅' : '🔴'} Anti-Link is now *${toggle.toUpperCase()}*`,
      ``,
      `_${toggle === 'on' ? 'Group links will be deleted automatically.' : 'Group links are now allowed.'}_`,
    ].join('\n'),
  }, { quoted: msg });
};

module.exports.enforce = enforce;

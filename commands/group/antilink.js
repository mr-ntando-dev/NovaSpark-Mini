'use strict';
const { getGroup, setGroup } = require('../../database');

const LINK_REGEX = /https?:\/\/(?:chat\.whatsapp\.com|wa\.me)\/\S+/i;

/**
 * Called from handler on every group message to enforce anti-link.
 */
async function enforce(sock, msg) {
  const jid  = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return;

  const gs = getGroup(jid);
  if (!gs.antilink) return;

  const body =
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption || '';

  if (!LINK_REGEX.test(body)) return;

  const sender = msg.key.participant || msg.key.remoteJid;

  // Check if sender is admin — don't delete admins' links
  try {
    const meta    = await sock.groupMetadata(jid);
    const admins  = meta.participants.filter(p => p.admin).map(p => p.id);
    if (admins.includes(sender)) return;
  } catch {}

  try { await sock.sendMessage(jid, { delete: msg.key }); } catch {}
  await sock.sendMessage(jid, {
    text: `🔗 @${sender.split('@')[0]} WhatsApp group links are not allowed here!`,
    mentions: [sender],
  });
}

/** `.antilink on/off` command */
module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return sock.sendMessage(jid, { text: '⚠️ This command is for groups only.' });

  const toggle = args[0]?.toLowerCase();
  if (!['on', 'off'].includes(toggle))
    return sock.sendMessage(jid, { text: '❓ Usage: `.antilink on` or `.antilink off`' });

  setGroup(jid, { antilink: toggle === 'on' });
  await sock.sendMessage(jid, { text: `🔗 Anti-Link is now *${toggle.toUpperCase()}*` });
};

module.exports.enforce = enforce;

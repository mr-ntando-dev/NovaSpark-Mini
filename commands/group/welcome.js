'use strict';
const { getGroup, setGroup } = require('../../database');

/** `.welcome on/off` command */
module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return sock.sendMessage(jid, { text: '⚠️ Groups only.' });

  const toggle = args[0]?.toLowerCase();
  if (!['on', 'off'].includes(toggle))
    return sock.sendMessage(jid, { text: '❓ Usage: `.welcome on` or `.welcome off`' });

  setGroup(jid, { welcome: toggle === 'on' });
  await sock.sendMessage(jid, { text: `👋 Welcome messages are now *${toggle.toUpperCase()}*` });
};

/** Called when a new participant joins */
module.exports.onJoin = async (sock, groupJid, newParticipants) => {
  const gs = getGroup(groupJid);
  if (!gs.welcome) return;

  try {
    const meta  = await sock.groupMetadata(groupJid);
    const count = meta.participants.length;
    for (const jid of newParticipants) {
      const num = jid.split('@')[0];
      const txt = `👋 Welcome to *${meta.subject}*, @${num}! 🎉\nWe now have *${count}* members.\nType *.menu* to see bot commands.`;
      await sock.sendMessage(groupJid, { text: txt, mentions: [jid] });
    }
  } catch {}
};

/** Called when a participant leaves */
module.exports.onLeave = async (sock, groupJid, leftParticipants) => {
  const gs = getGroup(groupJid);
  if (!gs.goodbye) return;

  try {
    const meta = await sock.groupMetadata(groupJid).catch(() => null);
    for (const jid of leftParticipants) {
      const num = jid.split('@')[0];
      await sock.sendMessage(groupJid, {
        text: `👋 @${num} has left *${meta?.subject || 'the group'}*. We will miss you!`,
        mentions: [jid],
      });
    }
  } catch {}
};

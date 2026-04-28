'use strict';

module.exports = async (sock, msg) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return sock.sendMessage(jid, { text: '⚠️ Groups only.' });

  const mentions = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  if (!mentions.length)
    return sock.sendMessage(jid, { text: '❓ Usage: `.kick @user`\nReply to or mention the user to kick.' });

  try {
    await sock.groupParticipantsUpdate(jid, mentions, 'remove');
    const tags = mentions.map(j => `@${j.split('@')[0]}`).join(', ');
    await sock.sendMessage(jid, {
      text: `✅ Kicked ${tags} from the group.`,
      mentions,
    });
  } catch (e) {
    await sock.sendMessage(jid, { text: `⚠️ Failed to kick: ${e.message}` });
  }
};

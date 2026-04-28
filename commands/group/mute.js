'use strict';

module.exports = async (sock, msg, args, isMute = true) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return sock.sendMessage(jid, { text: '⚠️ Groups only.' });

  try {
    await sock.groupSettingUpdate(jid, isMute ? 'announcement' : 'not_announcement');
    await sock.sendMessage(jid, {
      text: isMute
        ? '🔇 Group is now *muted*. Only admins can send messages.'
        : '🔊 Group is now *unmuted*. Everyone can send messages.',
    });
  } catch (e) {
    await sock.sendMessage(jid, { text: `⚠️ Failed: ${e.message}` });
  }
};

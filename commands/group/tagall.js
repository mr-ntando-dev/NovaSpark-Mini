'use strict';

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return sock.sendMessage(jid, { text: '⚠️ Groups only.' });

  try {
    const meta     = await sock.groupMetadata(jid);
    const members  = meta.participants.map(p => p.id);
    const tags     = members.map(j => `@${j.split('@')[0]}`).join(' ');
    const caption  = args.length ? args.join(' ') : '📢 Attention everyone!';

    await sock.sendMessage(jid, {
      text: `${caption}\n\n${tags}`,
      mentions: members,
    });
  } catch (e) {
    await sock.sendMessage(jid, { text: `⚠️ Failed: ${e.message}` });
  }
};

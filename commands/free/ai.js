'use strict';
const { chatAI } = require('../../utils/api');

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const query = args.join(' ').trim();
  if (!query) return sock.sendMessage(jid, { text: '❓ Please provide a question.\nExample: `.ask who is Elon Musk?`' });

  await sock.sendPresenceUpdate('composing', jid);
  const reply = await chatAI(query);
  await sock.sendMessage(jid, { text: `🤖 *NovaSpark AI:*\n\n${reply}` }, { quoted: msg });
};

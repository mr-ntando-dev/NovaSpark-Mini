/**
 * ⚡ NovaSpark Mini v2.0.0 — AI Command
 * .ask / .ai / .chat / .gpt
 * By Dev-Ntando
 */
'use strict';
const { chatAI } = require('../../utils/api');
const config     = require('../../config');

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const query = args.join(' ').trim();

  if (!query) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🤖  N O V A S P A R K   A I    ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `❓ *Usage:* \`${config.prefix}ask <your question>\``,
        ``,
        `*Examples:*`,
        `  ╰┈➤ \`${config.prefix}ask What is quantum computing?\``,
        `  ╰┈➤ \`${config.prefix}ai Write me a poem about rain\``,
        `  ╰┈➤ \`${config.prefix}chat Tell me a fun story\``,
      ].join('\n'),
    }, { quoted: msg });
  }

  await sock.sendPresenceUpdate('composing', jid);

  const reply = await chatAI(query);

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🤖  N O V A S P A R K   A I    ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `💬 *You asked:* _${query}_`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      ``,
      reply,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_⚡ Powered by NovaSpark AI · ${config.botName}_`,
    ].join('\n'),
  }, { quoted: msg });
};

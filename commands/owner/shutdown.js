/**
 * ⚡ NovaSpark Mini v2.0.0 — Shutdown
 * .shutdown  (owner only)
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;

  if (!ctx.isOwner)
    return sock.sendMessage(jid, { text: `❌ *Owner only command.*` }, { quoted: msg });

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🔴  S H U T D O W N`,
      `╚══════════════════════════════════╝`, '',
      `⚡ *${config.botName}* is shutting down...`,
      `_Goodbye! 👋_`,
    ].join('\n'),
  }, { quoted: msg });

  setTimeout(() => process.exit(0), 2500);
};

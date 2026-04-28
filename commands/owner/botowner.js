/**
 * ⚡ NovaSpark Mini v2.0.0 — Bot Owner Info
 * .botowner
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';

module.exports = async (sock, msg) => {
  const jid = msg.key.remoteJid;
  const owners = config.ownerNumber.map(n => `+${n}`).join('\n  ');

  await sock.sendMessage(jid, {
    text: [
      HDR,
      `║  👑  B O T   O W N E R`,
      FTR, '',
      `👤 *Name:* ${config.ownerName}`,
      `📞 *Number(s):*`,
      `  ${owners}`,
      '',
      `🤖 *Bot:* ${config.botName} v${config.botVersion}`,
      `⚡ _Contact the owner for support or premium plans._`,
    ].join('\n'),
  }, { quoted: msg });
};

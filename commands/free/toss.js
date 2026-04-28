/**
 * ⚡ NovaSpark Mini v2.0.0 — Coin Toss
 * .toss
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

module.exports = async (sock, msg) => {
  const result = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
  const emoji  = result === 'HEADS' ? '🪙' : '🏵️';

  await sock.sendMessage(msg.key.remoteJid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🪙  C O I N   T O S S          ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `${emoji} *It's ${result}!*`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_⚡ NovaSpark Mini · Totally fair, I promise_`,
    ].join('\n'),
  }, { quoted: msg });
};

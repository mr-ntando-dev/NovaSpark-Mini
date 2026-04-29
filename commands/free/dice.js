/**
 * ⚡ NovaSpark Mini — Dice Roller
 * Roll any number of dice with any number of sides.
 * Usage: .dice [NdS]  e.g.  .dice  .dice 2d6  .dice 3d20
 * By Dev-Ntando
 */
'use strict';

const crypto = require('crypto');
const config = require('../../config');

const DICE_EMOJI = { 1: '⚀', 2: '⚁', 3: '⚂', 4: '⚃', 5: '⚄', 6: '⚅' };

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const input = (args[0] || '1d6').toLowerCase().replace(/\s/g, '');

  // Parse NdS format
  const match = input.match(/^(\d+)d(\d+)$/);
  let count = 1, sides = 6;

  if (match) {
    count = Math.min(parseInt(match[1], 10), 10);   // max 10 dice
    sides = Math.min(parseInt(match[2], 10), 1000); // max d1000
  } else if (/^\d+$/.test(input)) {
    sides = Math.min(parseInt(input, 10), 1000);
  }

  if (count < 1 || sides < 2) {
    return sock.sendMessage(jid, {
      text: `⚠️ *Invalid dice format!*\n\nUsage: \`${config.prefix}dice [NdS]\`\nExample: \`${config.prefix}dice 2d6\`  or  \`${config.prefix}dice 3d20\``,
    }, { quoted: msg });
  }

  const rolls = Array.from({ length: count }, () => crypto.randomInt(1, sides + 1));
  const total = rolls.reduce((a, b) => a + b, 0);
  const avg   = (total / count).toFixed(1);
  const max   = count * sides;

  const rollDisplay = rolls.map(r => {
    if (sides === 6) return `${DICE_EMOJI[r] || r}`;
    return `[${r}]`;
  }).join('  ');

  const bar = '█'.repeat(Math.round((total / max) * 10)) + '░'.repeat(10 - Math.round((total / max) * 10));

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🎲  D I C E   R O L L E R      ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `🎲 *Rolling ${count}d${sides}...*`,
      ``,
      `${rollDisplay}`,
      ``,
      count > 1 ? `📊 *Results:* ${rolls.join(', ')}` : '',
      count > 1 ? `➕ *Total:*   ${total} / ${max}` : `➕ *Result:* ${total} / ${sides}`,
      count > 1 ? `📈 *Average:* ${avg}` : '',
      ``,
      `${bar}  ${Math.round((total / max) * 100)}%`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `📌 _Usage: ${config.prefix}dice [NdS]   e.g. ${config.prefix}dice 2d6_`,
      `_⚡ ${config.botName} · Games_`,
    ].filter(l => l !== '').join('\n'),
  }, { quoted: msg });
};

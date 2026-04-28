/**
 * ⚡ NovaSpark Mini v2.0.0 — Calculator
 * .calc <expression>
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

module.exports = async (sock, msg, args) => {
  const jid  = msg.key.remoteJid;
  const expr = args.join(' ').trim();

  if (!expr) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🧮  C A L C U L A T O R        ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `❓ *Usage:* \`${config.prefix}calc <expression>\``,
        ``,
        `*Examples:*`,
        `  ╰┈➤ \`${config.prefix}calc 15 * 3 + 7\``,
        `  ╰┈➤ \`${config.prefix}calc (100 / 4) * 2\``,
        `  ╰┈➤ \`${config.prefix}calc 2 ** 10\``,
        ``,
        `_Supports: + - * / ** % ( )_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // Sanitise: allow only numbers, operators, spaces, parentheses, dots
  const safe = expr.replace(/[^0-9+\-*/().% \t\n]/g, '');
  if (!safe) {
    return sock.sendMessage(jid, {
      text: `❌ *Invalid expression.*\n_Only numbers and operators allowed._`,
    }, { quoted: msg });
  }

  let result;
  try {
    // eslint-disable-next-line no-new-func
    result = Function(`"use strict"; return (${safe})`)();
    if (typeof result !== 'number' || !isFinite(result)) throw new Error('Result is not a finite number');
  } catch {
    return sock.sendMessage(jid, {
      text: `❌ *Could not evaluate:* \`${expr}\`\n_Check your expression and try again._`,
    }, { quoted: msg });
  }

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🧮  C A L C U L A T O R        ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `📥 *Expression:* \`${expr}\``,
      `📤 *Result:*     \`${result}\``,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_⚡ NovaSpark Mini · ${config.botName}_`,
    ].join('\n'),
  }, { quoted: msg });
};

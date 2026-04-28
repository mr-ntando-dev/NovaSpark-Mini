/**
 * ⚡ NovaSpark Mini v2.0.0 — Magic 8-Ball
 * .8ball <question>
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

const ANSWERS = [
  // Positive
  { text: 'It is certain.',            type: '✅' },
  { text: 'It is decidedly so.',       type: '✅' },
  { text: 'Without a doubt.',          type: '✅' },
  { text: 'Yes — definitely.',         type: '✅' },
  { text: 'You may rely on it.',       type: '✅' },
  { text: 'As I see it, yes.',         type: '✅' },
  { text: 'Most likely.',              type: '✅' },
  { text: 'Outlook is good.',          type: '✅' },
  { text: 'Signs point to yes.',       type: '✅' },
  // Neutral
  { text: 'Reply hazy, try again.',    type: '🟡' },
  { text: 'Ask again later.',          type: '🟡' },
  { text: 'Better not tell you now.',  type: '🟡' },
  { text: 'Cannot predict now.',       type: '🟡' },
  { text: 'Concentrate and ask again.', type: '🟡' },
  // Negative
  { text: 'Don\'t count on it.',       type: '❌' },
  { text: 'My reply is no.',           type: '❌' },
  { text: 'My sources say no.',        type: '❌' },
  { text: 'Outlook not so good.',      type: '❌' },
  { text: 'Very doubtful.',            type: '❌' },
];

module.exports = async (sock, msg, args) => {
  const jid      = msg.key.remoteJid;
  const question = args.join(' ').trim();

  if (!question) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🎱  M A G I C   8 - B A L L    ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `❓ *Usage:* \`${config.prefix}8ball <yes/no question>\``,
        ``,
        `*Example:*`,
        `  ╰┈➤ \`${config.prefix}8ball Will I be rich one day?\``,
      ].join('\n'),
    }, { quoted: msg });
  }

  const ans = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🎱  M A G I C   8 - B A L L    ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `❓ *Question:* _${question}_`,
      ``,
      `${ans.type} *Answer:* ${ans.text}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_⚡ NovaSpark Mini · The ball has spoken_`,
    ].join('\n'),
  }, { quoted: msg });
};

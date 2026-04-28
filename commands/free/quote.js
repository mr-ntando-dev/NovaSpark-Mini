'use strict';

const QUOTES = [
  { t: 'The only way to do great work is to love what you do.', a: 'Steve Jobs' },
  { t: 'In the middle of every difficulty lies opportunity.',   a: 'Albert Einstein' },
  { t: 'The future belongs to those who believe in their dreams.', a: 'Eleanor Roosevelt' },
  { t: 'Success is not final, failure is not fatal: it\'s the courage to continue that counts.', a: 'Winston Churchill' },
  { t: 'Be yourself; everyone else is already taken.',          a: 'Oscar Wilde' },
  { t: 'Believe you can and you\'re halfway there.',            a: 'Theodore Roosevelt' },
  { t: 'It does not matter how slowly you go, as long as you do not stop.', a: 'Confucius' },
  { t: 'You miss 100% of the shots you don\'t take.',          a: 'Wayne Gretzky' },
  { t: 'Whether you think you can or think you can\'t, you\'re right.', a: 'Henry Ford' },
  { t: 'The best time to plant a tree was 20 years ago. The second best time is now.', a: 'Chinese Proverb' },
];

module.exports = async (sock, msg) => {
  const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  await sock.sendMessage(msg.key.remoteJid, {
    text: `⭐ *Quote of the Moment*\n\n"${q.t}"\n\n— _${q.a}_`,
  }, { quoted: msg });
};

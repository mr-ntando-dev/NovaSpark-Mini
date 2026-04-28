/**
 * ⚡ NovaSpark Mini v2.0.0 — Motivational Quote
 * By Dev-Ntando
 */
'use strict';

const QUOTES = [
  { t: 'The only way to do great work is to love what you do.',            a: 'Steve Jobs' },
  { t: 'In the middle of every difficulty lies opportunity.',               a: 'Albert Einstein' },
  { t: 'The future belongs to those who believe in the beauty of their dreams.', a: 'Eleanor Roosevelt' },
  { t: 'Success is not final, failure is not fatal: it is the courage to continue that counts.', a: 'Winston Churchill' },
  { t: 'Be yourself; everyone else is already taken.',                      a: 'Oscar Wilde' },
  { t: 'Believe you can and you\'re halfway there.',                        a: 'Theodore Roosevelt' },
  { t: 'It does not matter how slowly you go, as long as you do not stop.', a: 'Confucius' },
  { t: 'You miss 100% of the shots you don\'t take.',                       a: 'Wayne Gretzky' },
  { t: 'Whether you think you can or think you can\'t, you\'re right.',     a: 'Henry Ford' },
  { t: 'The best time to plant a tree was 20 years ago. The second best time is now.', a: 'Chinese Proverb' },
  { t: 'An unexamined life is not worth living.',                           a: 'Socrates' },
  { t: 'The journey of a thousand miles begins with one step.',             a: 'Lao Tzu' },
  { t: 'Life is what happens when you\'re busy making other plans.',        a: 'John Lennon' },
  { t: 'The greatest glory in living lies not in never falling, but in rising every time we fall.', a: 'Nelson Mandela' },
  { t: 'Spread love everywhere you go. Let no one ever come to you without leaving happier.', a: 'Mother Teresa' },
  { t: 'When you reach the end of your rope, tie a knot in it and hang on.', a: 'Franklin D. Roosevelt' },
  { t: 'Always remember that you are absolutely unique. Just like everyone else.', a: 'Margaret Mead' },
  { t: 'In the end, it\'s not the years in your life that count. It\'s the life in your years.', a: 'Abraham Lincoln' },
  { t: 'Never let the fear of striking out keep you from playing the game.', a: 'Babe Ruth' },
  { t: 'Life is either a daring adventure or nothing at all.',              a: 'Helen Keller' },
  { t: 'The only impossible journey is the one you never begin.',           a: 'Tony Robbins' },
  { t: 'Do not go where the path may lead; go instead where there is no path and leave a trail.', a: 'Ralph Waldo Emerson' },
  { t: 'You will face many defeats in life, but never let yourself be defeated.',  a: 'Maya Angelou' },
  { t: 'It is during our darkest moments that we must focus to see the light.', a: 'Aristotle' },
  { t: 'Whoever is happy will make others happy too.',                      a: 'Anne Frank' },
];

module.exports = async (sock, msg) => {
  const q   = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  const day = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date().getDay()];

  await sock.sendMessage(msg.key.remoteJid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  ⭐  Q U O T E  O F  T H E  M O M E N T  ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `❝ ${q.t} ❞`,
      ``,
      `   — _*${q.a}*_`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_Happy ${day} · ⚡ NovaSpark Mini_`,
    ].join('\n'),
  }, { quoted: msg });
};

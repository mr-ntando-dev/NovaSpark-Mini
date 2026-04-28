/**
 * ⚡ NovaSpark Mini v2.0.0 — Random Joke
 * By Dev-Ntando
 */
'use strict';

const JOKES = [
  { s: 'Why do programmers prefer dark mode?',         p: 'Because light attracts bugs.' },
  { s: 'Why did the scarecrow win an award?',          p: 'He was outstanding in his field.' },
  { s: 'Why don\'t scientists trust atoms?',           p: 'Because they make up everything.' },
  { s: 'What do you call a fake noodle?',              p: 'An impasta.' },
  { s: 'Why do cows wear bells?',                      p: 'Because their horns don\'t work.' },
  { s: 'What do you call cheese that isn\'t yours?',   p: 'Nacho cheese.' },
  { s: 'I told my doctor I broke my arm in two places.', p: 'He told me to stop going to those places.' },
  { s: 'What do you call a sleeping dinosaur?',        p: 'A dino-snore!' },
  { s: 'How does a penguin build its house?',          p: 'Igloos it together.' },
  { s: 'Why can\'t you give Elsa a balloon?',          p: 'Because she\'ll let it go.' },
  { s: 'What do you call a fish without eyes?',        p: 'A fsh.' },
  { s: 'Why did the bicycle fall over?',               p: 'Because it was two-tired.' },
  { s: 'What do you call a factory that makes okay products?', p: 'A satis-factory.' },
  { s: 'Why did the math book look so stressed?',      p: 'It had too many problems.' },
  { s: 'What do you call a bear with no teeth?',       p: 'A gummy bear.' },
  { s: 'Why did the coffee file a police report?',     p: 'It got mugged.' },
  { s: 'What do you call a can opener that doesn\'t work?', p: 'A can\'t opener.' },
  { s: 'Why don\'t eggs tell jokes?',                  p: 'They\'d crack each other up.' },
  { s: 'What did the ocean say to the beach?',         p: 'Nothing, it just waved.' },
  { s: 'Why did the golfer bring extra socks?',        p: 'In case he got a hole in one.' },
  { s: 'What do you call a group of musicians who love pasta?', p: 'A fettuccine band.' },
  { s: 'Why is Peter Pan always flying?',              p: 'Because he Neverlands.' },
  { s: 'What do you get when you cross a snowman and a vampire?', p: 'Frostbite.' },
  { s: 'Why did the stadium get hot after the game?',  p: 'All the fans left.' },
  { s: 'What do you call a nervous javelin thrower?',  p: 'Shakespeare.' },
];

module.exports = async (sock, msg) => {
  const j   = JOKES[Math.floor(Math.random() * JOKES.length)];
  const num = Math.floor(Math.random() * 100) + 1;

  await sock.sendMessage(msg.key.remoteJid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  😂  R A N D O M   J O K E      ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `🎯 *Setup:*`,
      `  ${j.s}`,
      ``,
      `👉 *Punchline:*`,
      `  _${j.p}_`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_Joke #${num} · ⚡ NovaSpark Mini_`,
    ].join('\n'),
  }, { quoted: msg });
};

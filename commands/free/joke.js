'use strict';

const JOKES = [
  { s: 'Why do programmers prefer dark mode?',    p: 'Because light attracts bugs.' },
  { s: 'Why did the scarecrow win an award?',     p: 'He was outstanding in his field.' },
  { s: 'Why don\'t scientists trust atoms?',      p: 'Because they make up everything.' },
  { s: 'What do you call a fake noodle?',         p: 'An impasta.' },
  { s: 'Why do cows wear bells?',                 p: 'Because their horns don\'t work.' },
  { s: 'What do you call cheese that isn\'t yours?', p: 'Nacho cheese.' },
  { s: 'I told my doctor I broke my arm in two places.', p: 'He told me to stop going to those places.' },
  { s: 'Why can\'t you trust an atom?',           p: 'They make up literally everything.' },
  { s: 'What do you call a sleeping dinosaur?',   p: 'A dino-snore!' },
  { s: 'How does a penguin build its house?',     p: 'Igloos it together.' },
];

module.exports = async (sock, msg) => {
  const j = JOKES[Math.floor(Math.random() * JOKES.length)];
  await sock.sendMessage(msg.key.remoteJid, {
    text: `😂 *Random Joke*\n\n${j.s}\n\n👉 ${j.p}`,
  }, { quoted: msg });
};

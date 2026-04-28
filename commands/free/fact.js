/**
 * ⚡ NovaSpark Mini v2.0.0 — Random Fact
 * By Dev-Ntando
 */
'use strict';

const FACTS = [
  // Science
  'Honey never spoils. Archaeologists found 3,000-year-old honey in Egyptian tombs — still perfectly edible.',
  'A bolt of lightning is 5x hotter than the surface of the sun.',
  'The human brain generates about 20 watts of power — enough to light a dim bulb.',
  'Sharks are older than trees. They existed 450M years ago; trees only 350M.',
  'Octopuses have three hearts, blue blood, and can taste with their suckers.',
  'A bolt of lightning contains enough energy to toast 100,000 slices of bread.',
  'Bananas are technically berries — but strawberries are not.',
  'Your stomach gets a completely new lining every 3 to 4 days.',
  'DNA is so tightly packed that all your DNA stretched end-to-end would reach from Earth to Pluto 17 times.',
  'There are more possible chess games than atoms in the observable universe.',
  'Sound travels about 4x faster in water than in air.',
  'A group of flamingos is called a *flamboyance*.',
  'Wombats produce cube-shaped poop — the only animal in the world to do so.',
  'The Eiffel Tower grows up to 15 cm taller in summer due to thermal expansion.',
  'Cleopatra lived closer in time to the Moon landing than to the building of the pyramids.',
  // Technology
  'The first computer bug was a real insect — a moth found trapped in a Harvard computer relay in 1947.',
  'Google processes over 8.5 billion searches per day.',
  'The average smartphone has more computing power than NASA had when they landed on the Moon.',
  'The first text message ever sent read: "Merry Christmas."',
  'WiFi stands for nothing. The name was coined by a marketing firm — it has no technical meaning.',
  // Animals
  'Cats have 32 muscles in each ear.',
  'A snail can sleep for 3 years if conditions aren\'t favourable.',
  'Cows have best friends and get visibly stressed when separated.',
  'Dolphins give each other names and call out to specific individuals.',
  'Elephants are the only animals that cannot jump.',
  'Butterflies taste with their feet.',
  'Otters hold hands while sleeping so they don\'t drift apart.',
  'A group of owls is called a *parliament*.',
  // History & Geography
  'Oxford University is older than the Aztec Empire.',
  'The human average walking pace covers 100,000 miles in a lifetime — 4 laps around the Earth.',
  'There are more stars in the universe than grains of sand on all Earth\'s beaches.',
  'Russia has 11 time zones — more than any other country.',
  'The Sahara Desert was once a lush, green savanna just 6,000 years ago.',
  'Vatican City is the smallest country in the world at just 0.44 km².',
];

module.exports = async (sock, msg) => {
  const fact = FACTS[Math.floor(Math.random() * FACTS.length)];
  const num  = Math.floor(Math.random() * FACTS.length) + 1;

  await sock.sendMessage(msg.key.remoteJid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  💡  R A N D O M   F A C T      ║`,
      `╚══════════════════════════════════╝`,
      ``,
      fact,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_Fact #${num} · ⚡ NovaSpark Mini_`,
    ].join('\n'),
  }, { quoted: msg });
};

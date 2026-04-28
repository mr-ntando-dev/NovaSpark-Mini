'use strict';

const FACTS = [
  'Honey never spoils. Archaeologists found 3,000-year-old honey in Egyptian tombs still edible.',
  'A group of flamingos is called a *flamboyance*.',
  'Wombats produce cube-shaped poop — the only animal to do so.',
  'The Eiffel Tower can grow 15 cm taller in summer due to thermal expansion.',
  'Sharks are older than trees — they existed 450M years ago; trees only 350M.',
  'Octopuses have three hearts, blue blood, and can taste with their suckers.',
  'A bolt of lightning contains enough energy to toast 100,000 slices of bread.',
  'Bananas are technically berries, but strawberries are not.',
  'Your stomach gets a new lining every 3 to 4 days.',
  'The average person walks 100,000 miles in their lifetime — equivalent to 4 trips around the Earth.',
  'Cleopatra lived closer in time to the Moon landing than to the pyramids being built.',
  'Cats have 32 muscles in each ear.',
  'A snail can sleep for 3 years if conditions aren\'t right.',
  'Cows have best friends and get stressed when separated.',
  'The human brain uses 20% of the body\'s total energy.',
];

module.exports = async (sock, msg) => {
  const fact = FACTS[Math.floor(Math.random() * FACTS.length)];
  await sock.sendMessage(msg.key.remoteJid, {
    text: `💡 *Random Fact*\n\n${fact}`,
  }, { quoted: msg });
};

/**
 * ⚡ NovaSpark Mini — Text Reverser
 * Reverses text, or encodes/decodes as Zalgo or mirror text.
 * Usage: .reverse <text>  |  .reverse zalgo <text>  |  .reverse mirror <text>
 * By Dev-Ntando
 */
'use strict';

const config = require('../../config');

// Mirror character map
const MIRROR = {
  a:'ɐ',b:'q',c:'ɔ',d:'p',e:'ǝ',f:'ɟ',g:'ƃ',h:'ɥ',i:'ı',j:'ɾ',k:'ʞ',l:'l',
  m:'ɯ',n:'u',o:'o',p:'d',q:'b',r:'ɹ',s:'s',t:'ʇ',u:'n',v:'ʌ',w:'ʍ',x:'x',
  y:'ʎ',z:'z',A:'∀',B:'ᴮ',C:'Ɔ',D:'ᴰ',E:'Ǝ',F:'Ⅎ',G:'פ',H:'H',I:'I',J:'ſ',
  K:'ʞ',L:'˥',M:'W',N:'N',O:'O',P:'Ԁ',Q:'Q',R:'ᴚ',S:'S',T:'┴',U:'∩',V:'Λ',
  W:'M',X:'X',Y:'⅄',Z:'Z',
  '0':'0','1':'Ɩ','2':'ᄅ','3':'Ɛ','4':'ㄣ','5':'ϛ','6':'9','7':'ㄥ','8':'8','9':'6',
  '.':'˙',',':'\'','?':'¿','!':'¡','(':')',')':'(','{':'}','}':'{','[':']',']':'[',
  '<':'>','>':'<',"'":','
};

function flipText(text) {
  return text.split('').reverse().map(c => MIRROR[c] || c).join('');
}

// Zalgo generator — adds combining diacritics above/below
const ZALGO_UP   = ['\u0300','\u0301','\u0302','\u0303','\u0304','\u0305','\u0306','\u0308','\u030A','\u030B'];
const ZALGO_DOWN = ['\u0316','\u0317','\u0318','\u0319','\u031C','\u031D','\u031E','\u031F','\u0320','\u0322'];

function zalgoText(text, intensity = 3) {
  return text.split('').map(c => {
    if (c === ' ') return c;
    let out = c;
    for (let i = 0; i < intensity; i++) out += ZALGO_UP[Math.floor(Math.random() * ZALGO_UP.length)];
    for (let i = 0; i < intensity; i++) out += ZALGO_DOWN[Math.floor(Math.random() * ZALGO_DOWN.length)];
    return out;
  }).join('');
}

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;

  // Check for quoted message
  const quotedText = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation
                  || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text;

  const mode = ['zalgo', 'mirror', 'flip'].includes(args[0]?.toLowerCase()) ? args[0].toLowerCase() : 'reverse';
  const textArgs = mode !== 'reverse' ? args.slice(1) : args;
  const text = textArgs.join(' ') || quotedText;

  if (!text) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🔁  T E X T   T O O L S        ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `⚠️ *Provide text or reply to a message.*`,
        ``,
        `📌 *Usage:*`,
        `  ${config.prefix}reverse <text>        — reverse text`,
        `  ${config.prefix}reverse flip <text>   — upside-down flip`,
        `  ${config.prefix}reverse zalgo <text>  — creepy Zalgo text`,
        ``,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `_⚡ ${config.botName} · Text Tools_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  let result, modeLabel;

  if (mode === 'flip' || mode === 'mirror') {
    result    = flipText(text);
    modeLabel = '🙃 Flipped';
  } else if (mode === 'zalgo') {
    result    = zalgoText(text);
    modeLabel = '😱 Zalgo';
  } else {
    result    = text.split('').reverse().join('');
    modeLabel = '🔁 Reversed';
  }

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🔁  T E X T   T O O L S        ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `📝 *Original:*`,
      `${text}`,
      ``,
      `${modeLabel}:`,
      `${result}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_⚡ ${config.botName} · Text Tools_`,
    ].join('\n'),
  }, { quoted: msg });
};

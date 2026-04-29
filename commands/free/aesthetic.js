/**
 * ⚡ NovaSpark Mini — Aesthetic / Fancy Text Generator
 * Converts text to multiple stylised Unicode font styles.
 * Usage: .aesthetic <text>  |  .fancy <text>  |  .aesthetic bold <text>
 * By Dev-Ntando
 */
'use strict';

const config = require('../../config');

// ── Unicode font maps ────────────────────────────────────────────────────────
const FONTS = {
  fullwidth: {
    name: '　Ｆｕｌｌ　Ｗｉｄｔｈ',
    map: (c) => {
      const code = c.codePointAt(0);
      if (code >= 0x21 && code <= 0x7E) return String.fromCodePoint(code + 0xFEE0);
      if (c === ' ') return '\u3000';
      return c;
    },
  },
  bold: {
    name: '𝐁𝐨𝐥𝐝',
    map: c => {
      const a = c.codePointAt(0);
      if (a >= 65 && a <= 90)  return String.fromCodePoint(a + 0x1D3BF); // A-Z
      if (a >= 97 && a <= 122) return String.fromCodePoint(a + 0x1D3B9); // a-z
      if (a >= 48 && a <= 57)  return String.fromCodePoint(a + 0x1D7CE); // 0-9
      return c;
    },
  },
  italic: {
    name: '𝘐𝘵𝘢𝘭𝘪𝘤',
    map: c => {
      const a = c.codePointAt(0);
      if (a >= 65 && a <= 90)  return String.fromCodePoint(a + 0x1D3F3);
      if (a >= 97 && a <= 122) return String.fromCodePoint(a === 104 ? 0x210E : a + 0x1D3ED);
      return c;
    },
  },
  script: {
    name: '𝒮𝒸𝓇𝒾𝓅𝓉',
    map: c => {
      const a = c.codePointAt(0);
      const skipU = [0x42, 0x45, 0x46, 0x48, 0x49, 0x4C, 0x4D, 0x52];
      const skipL = [0x65, 0x67, 0x6F];
      if (a >= 65 && a <= 90  && !skipU.includes(a)) return String.fromCodePoint(a + 0x1D455);
      if (a >= 97 && a <= 122 && !skipL.includes(a)) return String.fromCodePoint(a + 0x1D44F);
      return c;
    },
  },
  double: {
    name: '𝔻𝕠𝕦𝕓𝕝𝕖',
    map: c => {
      const a = c.codePointAt(0);
      const skipU2 = [0x43, 0x48, 0x4E, 0x50, 0x51, 0x52, 0x5A];
      if (a >= 65 && a <= 90  && !skipU2.includes(a)) return String.fromCodePoint(a + 0x1D4F7);
      if (a >= 97 && a <= 122) return String.fromCodePoint(a + 0x1D4F1);
      if (a >= 48 && a <= 57)  return String.fromCodePoint(a + 0x1D7A8);
      return c;
    },
  },
  bubble: {
    name: 'Ⓑⓤⓑⓑⓛⓔ',
    map: c => {
      const a = c.codePointAt(0);
      if (a >= 65 && a <= 90)  return String.fromCodePoint(a + 0x24B6 - 65);
      if (a >= 97 && a <= 122) return String.fromCodePoint(a + 0x24D0 - 97);
      return c;
    },
  },
  small_caps: {
    name: 'Sᴍᴀʟʟ Cᴀᴘs',
    map: c => {
      const map = {a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ꜰ',g:'ɢ',h:'ʜ',i:'ɪ',j:'ᴊ',k:'ᴋ',l:'ʟ',
                   m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'Q',r:'ʀ',s:'s',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ'};
      return map[c.toLowerCase()] || c;
    },
  },
};

function convert(text, font) {
  return text.split('').map(c => font.map(c)).join('');
}

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;

  const quotedText = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation
                  || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text;

  // Check if first arg is a specific style
  const styles = Object.keys(FONTS);
  const style  = styles.includes(args[0]?.toLowerCase()) ? args.shift().toLowerCase() : null;
  const text   = args.join(' ') || quotedText;

  if (!text) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  ✨  F A N C Y   T E X T        ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `⚠️ *Provide text or reply to a message.*`,
        ``,
        `📌 *Usage:*`,
        `  ${config.prefix}fancy <text>`,
        `  ${config.prefix}aesthetic bold <text>`,
        ``,
        `🎨 *Styles:* ${styles.join(' · ')}`,
        ``,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `_⚡ ${config.botName} · Text Tools_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  if (style) {
    const font   = FONTS[style];
    const result = convert(text, font);
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  ✨  F A N C Y   T E X T        ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `🔤 *Style:* ${font.name}`,
        ``,
        result,
        ``,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `_⚡ ${config.botName} · Text Tools_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // Show all styles
  const lines = [
    `╔══════════════════════════════════╗`,
    `║  ✨  F A N C Y   T E X T        ║`,
    `╚══════════════════════════════════╝`,
    ``,
    `📝 *Original:* ${text}`,
    ``,
  ];
  for (const [key, font] of Object.entries(FONTS)) {
    lines.push(`*${font.name}*`);
    lines.push(convert(text, font));
    lines.push('');
  }
  lines.push(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  lines.push(`_⚡ ${config.botName} · Text Tools_`);

  await sock.sendMessage(jid, { text: lines.join('\n') }, { quoted: msg });
};

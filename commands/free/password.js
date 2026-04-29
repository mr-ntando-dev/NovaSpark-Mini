/**
 * ⚡ NovaSpark Mini — Secure Password Generator
 * Generates a cryptographically random password.
 * Usage: .password [length] [type]
 *   type: strong (default) | pin | words | hex
 * By Dev-Ntando
 */
'use strict';

const crypto = require('crypto');
const config = require('../../config');

const UPPER   = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER   = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS  = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{}|;:,.<>?';
const WORDS   = [
  'apple','brave','cloud','delta','eagle','flame','ghost','honey','ivory','jumbo',
  'karma','lemon','mango','noble','ocean','piano','quest','river','storm','tiger',
  'ultra','vivid','water','xenon','yodel','zebra','alpha','blaze','crisp','drift',
];

function randomChar(charset) {
  return charset[crypto.randomInt(0, charset.length)];
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function generateStrong(len) {
  const pool  = UPPER + LOWER + DIGITS + SYMBOLS;
  // Guarantee at least one of each category
  const chars = [
    randomChar(UPPER),
    randomChar(LOWER),
    randomChar(DIGITS),
    randomChar(SYMBOLS),
  ];
  for (let i = chars.length; i < len; i++) chars.push(randomChar(pool));
  return shuffle(chars).join('');
}

function generatePin(len) {
  return Array.from({ length: len }, () => randomChar(DIGITS)).join('');
}

function generateWords(count) {
  return Array.from({ length: count }, () => WORDS[crypto.randomInt(0, WORDS.length)]).join('-');
}

function generateHex(len) {
  return crypto.randomBytes(Math.ceil(len / 2)).toString('hex').slice(0, len).toUpperCase();
}

function strength(pass) {
  let score = 0;
  if (/[a-z]/.test(pass)) score++;
  if (/[A-Z]/.test(pass)) score++;
  if (/[0-9]/.test(pass)) score++;
  if (/[^a-zA-Z0-9]/.test(pass)) score++;
  if (pass.length >= 16) score++;
  if (score <= 2) return '🔴 Weak';
  if (score === 3) return '🟡 Medium';
  if (score === 4) return '🟢 Strong';
  return '🔵 Very Strong';
}

module.exports = async (sock, msg, args) => {
  const jid  = msg.key.remoteJid;
  const type = (args[1] || 'strong').toLowerCase();
  let   len  = parseInt(args[0], 10);

  let password;
  let note;

  if (type === 'pin') {
    len = (!isNaN(len) && len >= 4 && len <= 20) ? len : 6;
    password = generatePin(len);
    note     = `${len}-digit PIN`;
  } else if (type === 'words') {
    len = (!isNaN(len) && len >= 2 && len <= 8) ? len : 4;
    password = generateWords(len);
    note     = `${len}-word passphrase`;
  } else if (type === 'hex') {
    len = (!isNaN(len) && len >= 8 && len <= 64) ? len : 32;
    password = generateHex(len);
    note     = `${len}-char hex key`;
  } else {
    len = (!isNaN(len) && len >= 8 && len <= 128) ? len : 16;
    password = generateStrong(len);
    note     = `${len}-char strong password`;
  }

  const str = type === 'pin' || type === 'hex' ? '' : `\n🛡️ *Strength:* ${strength(password)}`;

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🔐  P A S S W O R D  G E N     ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `🔑 *Your ${note}:*`,
      ``,
      `\`\`\`${password}\`\`\``,
      ``,
      `${str}`,
      `📋 _Copy carefully — spaces not included_`,
      `⚠️ _Do not share this with anyone_`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `📌 *Types:* \`${config.prefix}password [len] strong\``,
      `         \`${config.prefix}password [len] pin\``,
      `         \`${config.prefix}password [count] words\``,
      `         \`${config.prefix}password [len] hex\``,
      `_⚡ ${config.botName} · Security Tools_`,
    ].join('\n'),
  }, { quoted: msg });
};

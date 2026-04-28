/**
 * ⚡ NovaSpark Mini v2.0.0 — Translate
 * .tr <lang_code> <text>  OR  .tr <text>  (auto-detect → English)
 * Uses MyMemory free API (no key, 500 words/day free)
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

// Common lang code shortcuts
const ALIASES = {
  en: 'en', english: 'en',
  fr: 'fr', french: 'fr',
  es: 'es', spanish: 'es',
  pt: 'pt', portuguese: 'pt',
  de: 'de', german: 'de',
  it: 'it', italian: 'it',
  nl: 'nl', dutch: 'nl',
  ru: 'ru', russian: 'ru',
  ar: 'ar', arabic: 'ar',
  zh: 'zh', chinese: 'zh',
  ja: 'ja', japanese: 'ja',
  ko: 'ko', korean: 'ko',
  hi: 'hi', hindi: 'hi',
  sw: 'sw', swahili: 'sw',
  af: 'af', afrikaans: 'af',
  zu: 'zu', zulu: 'zu',
  sn: 'sn', shona: 'sn',
  nd: 'nd', ndebele: 'nd',
  tr: 'tr', turkish: 'tr',
  pl: 'pl', polish: 'pl',
  sv: 'sv', swedish: 'sv',
};

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;

  if (!args.length) {
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  🌐  T R A N S L A T E`, FTR, '',
        `❓ *Usage:*`,
        `  \`${config.prefix}tr <lang> <text>\`  — translate to language`,
        `  \`${config.prefix}tr <text>\`  — translate to English`,
        '',
        `📋 *Common codes:* en fr es de pt ar zh ja hi sw zu sn`,
        `💡 _Example: .tr fr Hello, how are you?_`,
        '', SEP, `_⚡ ${config.botName} · Tools_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // Determine target lang and text
  let targetLang = 'en';
  let text;
  const first = args[0].toLowerCase();
  if (ALIASES[first] && args.length > 1) {
    targetLang = ALIASES[first];
    text = args.slice(1).join(' ');
  } else {
    text = args.join(' ');
  }

  if (!text.trim()) {
    return sock.sendMessage(jid, { text: `❌ *No text to translate.*` }, { quoted: msg });
  }

  try {
    await sock.sendPresenceUpdate('composing', jid);

    const res = await axios.get(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=auto|${targetLang}`,
      { timeout: 15000 }
    );
    const data       = res.data?.responseData;
    const translated = data?.translatedText;
    const detectedFrom = res.data?.matches?.[0]?.source || 'auto';

    if (!translated || translated === text) {
      return sock.sendMessage(jid, {
        text: `❌ *Translation failed or text is already in target language.*`,
      }, { quoted: msg });
    }

    await sock.sendMessage(jid, {
      text: [
        HDR, `║  🌐  T R A N S L A T E`, FTR, '',
        `📝 *Original* _(${detectedFrom}):_`,
        `  ${text}`, '',
        `✅ *Translated* _(${targetLang}):_`,
        `  ${translated}`,
        '', SEP, `_⚡ ${config.botName} · MyMemory_`,
      ].join('\n'),
    }, { quoted: msg });

  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *Translation failed.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

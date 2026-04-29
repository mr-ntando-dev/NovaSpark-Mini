/**
 * ⚡ NovaSpark Mini — .voice / .tts / .speak
 * Text to Speech — sends an audio message
 * Uses Google TTS (free, no key needed)
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const TOP  = '╔══〔 🎙️ 〕══════════════════════╗';
const BOT  = '╚══〔 ⚡ 〕══════════════════════╝';
const THIN = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';

// Detect language code from text (simple heuristic)
function detectLang(text) {
  // Basic detection — default English
  const t = text.toLowerCase();
  if (/[\u4e00-\u9fff]/.test(t)) return 'zh';
  if (/[\u0600-\u06ff]/.test(t)) return 'ar';
  if (/[\u0900-\u097f]/.test(t)) return 'hi';
  if (/[\u0400-\u04ff]/.test(t)) return 'ru';
  return 'en';
}

module.exports = async function tts(sock, msg, args) {
  const jid = msg.key.remoteJid;
  const P   = config.prefix;

  // Support quoting a message to read it aloud
  const quotedText = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation
    || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text
    || null;

  const text = args.join(' ').trim() || quotedText;

  if (!text) {
    return sock.sendMessage(jid, {
      text: [
        TOP,
        `║  🎙️  *V O I C E*   ·   ${config.botName}`,
        BOT,
        ``,
        `❓ *How to use:*`,
        THIN,
        `  ╰┈➤ *${P}voice* Hello, this is NovaSpark!`,
        `  ╰┈➤ *${P}tts* Good morning everyone`,
        `  ╰┈➤ Quote any message + *${P}voice* to read it aloud`,
        ``,
        `💡 _Supports multiple languages — it auto-detects!_`,
        `📏 _Max 200 characters per request._`,
        ``,
        THIN,
        `_⚡ Nova Voice · ${config.botName} by Dev-Ntando_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  if (text.length > 200) {
    return sock.sendMessage(jid, {
      text: `⚠️ *Text too long!*\nMax 200 characters. Your text has *${text.length}* characters.\n\nTrim it down and try again.`,
    }, { quoted: msg });
  }

  try { await sock.sendMessage(jid, { react: { text: '🎙️', key: msg.key } }); } catch {}

  try {
    const lang = detectLang(text);
    // Google TTS endpoint (public, no key required for short text)
    const url  = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${lang}&client=tw-ob&q=${encodeURIComponent(text)}`;

    const resp = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 20000,
      headers: {
        'User-Agent':  'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        'Referer':     'https://translate.google.com/',
        'Accept':      'audio/mpeg, audio/mp3, */*',
      },
    });

    const audioBuffer = Buffer.from(resp.data);
    if (audioBuffer.length < 100) throw new Error('TTS returned empty audio');

    await sock.sendMessage(jid, {
      audio:    audioBuffer,
      mimetype: 'audio/mp4',
      ptt:      true,   // sends as voice note (push-to-talk)
    }, { quoted: msg });

    try { await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } }); } catch {}

  } catch (e) {
    console.error('[tts]', e.message);
    try { await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }); } catch {}
    await sock.sendMessage(jid, {
      text: `❌ *Voice generation failed.*\n_${e.message}_\n\nTry again in a moment.`,
    }, { quoted: msg });
  }
};

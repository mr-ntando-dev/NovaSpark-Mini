/**
 * ⚡ NovaSpark Mini — .imagine / .img
 * AI Image Generation via Pollinations.ai (free, no key needed)
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const TOP  = '╔══〔 🎨 〕══════════════════════╗';
const BOT  = '╚══〔 ⚡ 〕══════════════════════╝';
const THIN = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';

module.exports = async function imagine(sock, msg, args) {
  const jid    = msg.key.remoteJid;
  const prompt = args.join(' ').trim();
  const P      = config.prefix;

  if (!prompt) {
    return sock.sendMessage(jid, {
      text: [
        TOP,
        `║  🎨  *I M A G I N E*   ·   ${config.botName}`,
        BOT,
        ``,
        `❓ *Usage:*`,
        THIN,
        `  ╰┈➤ *${P}imagine* _a futuristic city at sunset_`,
        `  ╰┈➤ *${P}img* _cute anime cat with lightning powers_`,
        `  ╰┈➤ *${P}imagine* _portrait of a Zulu warrior, ultra-realistic_`,
        ``,
        `💡 _Be as descriptive as possible for better results!_`,
        ``,
        THIN,
        `_⚡ Powered by Nova AI · ${config.botName}_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // Send thinking reaction + status
  try { await sock.sendMessage(jid, { react: { text: '🎨', key: msg.key } }); } catch {}
  await sock.sendMessage(jid, {
    text: `🎨 _Nova is painting your image..._\n\n> "${prompt}"\n\n⏳ _This takes ~10–20 seconds..._`,
  }, { quoted: msg });

  try {
    // Pollinations image endpoint — completely free, no API key
    const seed     = Math.floor(Math.random() * 99999);
    const encoded  = encodeURIComponent(prompt);
    const imageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&seed=${seed}&nologo=true&enhance=true`;

    // Fetch the image as a buffer
    const resp = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 60000,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });

    const imageBuffer = Buffer.from(resp.data);

    const caption = [
      TOP,
      `║  🎨  *I M A G I N E*   ·   ${config.botName}`,
      BOT,
      ``,
      `✏️ *Prompt:*`,
      `_"${prompt}"_`,
      ``,
      THIN,
      `_⚡ Nova AI Art · ${config.botName} by Dev-Ntando_`,
    ].join('\n');

    await sock.sendMessage(jid, {
      image:   imageBuffer,
      caption: caption,
      mimetype: 'image/jpeg',
    }, { quoted: msg });

    try { await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } }); } catch {}

  } catch (e) {
    console.error('[imagine]', e.message);
    try { await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }); } catch {}
    await sock.sendMessage(jid, {
      text: `❌ *Image generation failed.*\n\n_${e.message}_\n\n💡 Try a different prompt or try again in a moment.`,
    }, { quoted: msg });
  }
};

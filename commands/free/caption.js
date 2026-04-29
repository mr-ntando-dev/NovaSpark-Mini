/**
 * ⚡ NovaSpark Mini — .caption / .desc / .describe
 * AI Image Captioning — send or quote an image to describe it
 * Uses Pollinations vision endpoint (free, no key)
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');
const { chatAI } = require('../../utils/api');

const TOP  = '╔══〔 👁️ 〕══════════════════════╗';
const BOT  = '╚══〔 ⚡ 〕══════════════════════╝';
const THIN = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';
const SEP  = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

module.exports = async function caption(sock, msg, args) {
  const jid = msg.key.remoteJid;
  const P   = config.prefix;

  // Find the image — either in the current message or the quoted message
  const targetMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage
    ? { message: msg.message.extendedTextMessage.contextInfo.quotedMessage }
    : msg;

  const imgMsg = targetMsg.message?.imageMessage
    || targetMsg.message?.viewOnceMessage?.message?.imageMessage
    || null;

  if (!imgMsg) {
    return sock.sendMessage(jid, {
      text: [
        TOP,
        `║  👁️  *V I S I O N*   ·   ${config.botName}`,
        BOT,
        ``,
        `❓ *How to use:*`,
        THIN,
        `  ╰┈➤ Send an image with *${P}caption* as the caption`,
        `  ╰┈➤ Or *quote* any image and reply with *${P}caption*`,
        `  ╰┈➤ Add a custom question: *${P}caption what breed is this dog?*`,
        ``,
        `💡 _Nova will describe, analyse, and explain the image._`,
        ``,
        THIN,
        `_⚡ Nova Vision · ${config.botName} by Dev-Ntando_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  const question = args.join(' ').trim() || 'Describe this image in detail. What do you see?';

  try { await sock.sendMessage(jid, { react: { text: '👁️', key: msg.key } }); } catch {}
  await sock.sendMessage(jid, {
    text: `👁️ _Nova is analysing the image..._\n\n💡 _${question}_`,
  }, { quoted: msg });

  try {
    // Download the image buffer using Baileys downloadMediaMessage
    const { downloadMediaMessage } = require('@whiskeysockets/baileys');
    const _silentLogger = {
      warn: () => {}, info: () => {}, error: () => {}, debug: () => {}, trace: () => {},
      child: () => ({ warn:()=>{}, info:()=>{}, error:()=>{}, debug:()=>{}, trace:()=>{}, child:()=>({}) }),
    };

    const imgBuf = await downloadMediaMessage(
      targetMsg,
      'buffer',
      {},
      { logger: _silentLogger }
    );

    if (!imgBuf || imgBuf.length < 100) throw new Error('Downloaded image is empty or too small');

    const b64  = imgBuf.toString('base64');
    const mime = imgMsg.mimetype || 'image/jpeg';

    // Use Pollinations vision API
    let description;
    try {
      const resp = await axios.post(
        'https://text.pollinations.ai/',
        {
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text',       text: question },
                { type: 'image_url',  image_url: { url: `data:${mime};base64,${b64}` } },
              ],
            },
          ],
          model:  'openai',
          seed:   Math.floor(Math.random() * 9999),
          private: true,
        },
        { timeout: 30000, headers: { 'Content-Type': 'application/json' } }
      );
      description = typeof resp.data === 'string'
        ? resp.data.trim()
        : resp.data?.choices?.[0]?.message?.content?.trim();
    } catch {
      // Fallback: ask text AI to imagine based on context
      description = await chatAI(
        'The user shared an image but vision analysis failed. Tell them: "I can see you sent an image, but my vision is currently limited. Try again in a moment or describe what you need help with!"',
        'You are Nova, a helpful WhatsApp bot.'
      );
    }

    if (!description) throw new Error('No description returned');

    const body = description
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .map(l => `▸ ${l}`)
      .join('\n');

    await sock.sendMessage(jid, {
      text: [
        TOP,
        `║  👁️  *V I S I O N*   ·   ${config.botName}`,
        BOT,
        ``,
        `💬 *Question:* _${question}_`,
        ``,
        SEP,
        ``,
        body,
        ``,
        THIN,
        `_⚡ Nova Vision AI · ${config.botName} by Dev-Ntando_`,
      ].join('\n'),
    }, { quoted: msg });

    try { await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } }); } catch {}

  } catch (e) {
    console.error('[caption]', e.message);
    try { await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }); } catch {}
    await sock.sendMessage(jid, {
      text: `❌ *Vision analysis failed.*\n\n_${e.message}_\n\nTry again in a moment.`,
    }, { quoted: msg });
  }
};

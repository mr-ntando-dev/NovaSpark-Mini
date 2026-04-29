/**
 * ⚡ NovaSpark Mini — Sticker to Image
 * Converts a quoted sticker back to a PNG image.
 * By Dev-Ntando
 */
'use strict';

const config = require('../../config');

module.exports = async (sock, msg) => {
  const jid    = msg.key.remoteJid;
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const stickerMsg = msg.message?.stickerMessage || quoted?.stickerMessage;

  if (!stickerMsg) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🖼️  S T I C K E R → I M A G E  ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `⚠️ *No sticker found!*`,
        ``,
        `📌 *Usage:* Reply to any sticker with`,
        `  *${config.prefix}toimage*`,
        ``,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `_⚡ ${config.botName} · Image Tools_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  await sock.sendMessage(jid, { react: { text: '🖼️', key: msg.key } }).catch(() => {});

  try {
    const { downloadMediaMessage } = require('@whiskeysockets/baileys');
    const buffer = await downloadMediaMessage(
      quoted ? { message: quoted, key: { ...msg.key, id: msg.message?.extendedTextMessage?.contextInfo?.stanzaId || msg.key.id } } : msg,
      'buffer',
      {},
      { logger: { warn: () => {}, info: () => {}, error: () => {}, debug: () => {}, trace: () => {}, child: () => ({warn:()=>{},info:()=>{},error:()=>{},debug:()=>{},trace:()=>{},child:()=>({})}) } }
    );

    await sock.sendMessage(jid, {
      image: buffer,
      caption: `🖼️ *Sticker converted to image!*\n_⚡ ${config.botName}_`,
      mimetype: 'image/png',
    }, { quoted: msg });

    await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } }).catch(() => {});
  } catch (err) {
    await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }).catch(() => {});
    await sock.sendMessage(jid, {
      text: `❌ *Conversion failed.*\n_${err.message || 'Unknown error'}_`,
    }, { quoted: msg });
  }
};

/**
 * ⚡ NovaSpark Mini — Sticker Maker
 * Converts a quoted/sent image or video (≤5s) to a WhatsApp sticker.
 * By Dev-Ntando
 */
'use strict';

const config = require('../../config');

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;

  // Find the media message — either the direct message or its quoted context
  const quoted  = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const imgMsg  = msg.message?.imageMessage
               || msg.message?.videoMessage
               || quoted?.imageMessage
               || quoted?.videoMessage;

  if (!imgMsg) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🎨  S T I C K E R  M A K E R   ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `⚠️ *No image found!*`,
        ``,
        `📌 *Usage:*`,
        `  • Send an image with caption *${config.prefix}sticker*`,
        `  • Or reply to any image with *${config.prefix}sticker*`,
        ``,
        `💡 _Supports images and short videos (≤5s)_`,
        ``,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `_⚡ ${config.botName} · Sticker Studio_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // Custom pack/author from args: .sticker PackName | AuthorName
  const combined = args.join(' ');
  const parts    = combined.split('|').map(s => s.trim());
  const packname = parts[0] || config.botName || 'NovaSpark';
  const author   = parts[1] || config.ownerName || 'Dev-Ntando';

  await sock.sendMessage(jid, { react: { text: '🎨', key: msg.key } }).catch(() => {});

  try {
    // Download the media buffer
    const { downloadMediaMessage } = require('@whiskeysockets/baileys');
    const buffer = await downloadMediaMessage(
      quoted ? { message: quoted, key: { ...msg.key, id: msg.message?.extendedTextMessage?.contextInfo?.stanzaId || msg.key.id } } : msg,
      'buffer',
      {},
      { logger: { warn: () => {}, info: () => {}, error: () => {}, debug: () => {}, trace: () => {}, child: () => ({warn:()=>{},info:()=>{},error:()=>{},debug:()=>{},trace:()=>{},child:()=>({})}) } }
    );

    await sock.sendMessage(jid, {
      sticker: buffer,
      stickerMetadata: { pack: packname, author },
    }, { quoted: msg });

    await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } }).catch(() => {});
  } catch (err) {
    await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }).catch(() => {});
    await sock.sendMessage(jid, {
      text: `❌ *Sticker creation failed.*\n\n_Reason: ${err.message || 'Unknown error'}_\n\n💡 Try a smaller image or shorter video.`,
    }, { quoted: msg });
  }
};

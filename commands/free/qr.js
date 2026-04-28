'use strict';
const QRCode = require('qrcode');

module.exports = async (sock, msg, args) => {
  const jid  = msg.key.remoteJid;
  const text = args.join(' ').trim();
  if (!text) return sock.sendMessage(jid, { text: '❓ Usage: `.qr <text or URL>`' });

  try {
    const buffer = await QRCode.toBuffer(text, { width: 512, margin: 2 });
    await sock.sendMessage(jid, {
      image: buffer,
      caption: `🔳 *QR Code Generated*\nText: \`${text}\``,
    }, { quoted: msg });
  } catch (e) {
    await sock.sendMessage(jid, { text: '⚠️ Failed to generate QR code.' });
  }
};

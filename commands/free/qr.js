/**
 * ⚡ NovaSpark Mini v2.0.0 — QR Code Generator
 * .qr <text or URL>
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

module.exports = async (sock, msg, args) => {
  const jid  = msg.key.remoteJid;
  const text = args.join(' ').trim();

  if (!text) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  📱  Q R   C O D E              ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `❓ *Usage:* \`${config.prefix}qr <text or URL>\``,
        ``,
        `*Examples:*`,
        `  ╰┈➤ \`${config.prefix}qr https://yourwebsite.com\``,
        `  ╰┈➤ \`${config.prefix}qr Hello World\``,
      ].join('\n'),
    }, { quoted: msg });
  }

  const encoded  = encodeURIComponent(text);
  const qrUrl    = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encoded}&color=000000&bgcolor=FFFFFF&margin=20`;

  try {
    const axios = require('axios');
    const res   = await axios.get(qrUrl, { responseType: 'arraybuffer', timeout: 15000 });
    const buf   = Buffer.from(res.data);

    await sock.sendMessage(jid, {
      image: buf,
      caption: [
        `╔══════════════════════════════════╗`,
        `║  📱  Q R   C O D E              ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `📄 *Content:* ${text.slice(0, 60)}${text.length > 60 ? '...' : ''}`,
        ``,
        `_⚡ NovaSpark Mini · Scan with any QR reader_`,
      ].join('\n'),
    }, { quoted: msg });
  } catch {
    // Fallback: send as link if image fails
    await sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  📱  Q R   C O D E              ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `📄 *Content:* ${text}`,
        ``,
        `🔗 *QR Link:*`,
        qrUrl,
        ``,
        `_Open the link to view your QR code._`,
        `_⚡ NovaSpark Mini_`,
      ].join('\n'),
    }, { quoted: msg });
  }
};

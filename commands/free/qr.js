/**
 * ⚡ NovaSpark Mini v2.0.0 — QR Code Generator
 * .qr <text or URL>
 * By Dev-Ntando
 *
 * Fix: generate QR locally with the bundled 'qrcode' package (primary).
 * No external HTTP request = no network timeouts, works on all hosts.
 * External api.qrserver.com is kept as a secondary fallback.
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

  const caption = [
    `╔══════════════════════════════════╗`,
    `║  📱  Q R   C O D E              ║`,
    `╚══════════════════════════════════╝`,
    ``,
    `📄 *Content:* ${text.slice(0, 60)}${text.length > 60 ? '...' : ''}`,
    ``,
    `_⚡ NovaSpark Mini · Scan with any QR reader_`,
  ].join('\n');

  // Primary: generate locally using the bundled 'qrcode' package.
  // This never fails due to network issues and works on all hosting platforms.
  try {
    const QRCode = require('qrcode');
    const buf    = await QRCode.toBuffer(text, {
      type:                 'png',
      width:                400,
      margin:               2,
      color:                { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    });
    return await sock.sendMessage(jid, { image: buf, caption }, { quoted: msg });
  } catch (localErr) {
    // Local generation failed — fall through to external API
  }

  // Secondary: external api.qrserver.com
  const encoded = encodeURIComponent(text);
  const qrUrl   = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encoded}&color=000000&bgcolor=FFFFFF&margin=20`;

  try {
    const axios = require('axios');
    const res   = await axios.get(qrUrl, { responseType: 'arraybuffer', timeout: 15000 });
    const buf   = Buffer.from(res.data);
    return await sock.sendMessage(jid, { image: buf, caption }, { quoted: msg });
  } catch {
    // Both methods failed — send a clickable link as last resort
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

/**
 * ⚡ NovaSpark Mini v2.0.0 — GIF Search
 * .gif <query>  (aliases: .giphy)
 * Uses Tenor API v2 (free, no key needed for basic)
 * Sends a random GIF from top 10 results
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const TENOR_KEY = process.env.TENOR_API_KEY || 'AIzaSyDCMmJRfj-4m3qpJbvpCtXjvHyBBuE0-3I'; // Tenor demo key

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const query = args.join(' ').trim();

  if (!query) {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🎞️  G I F   S E A R C H`,
        `╚══════════════════════════════════╝`, '',
        `❓ *Usage:* \`${config.prefix}gif <query>\``,
        `💡 _Example: .gif happy dance_`,
        '',
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `_⚡ ${config.botName} · Search_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendPresenceUpdate('composing', jid);
    await sock.sendMessage(jid, { react: { text: '🎞️', key: msg.key } });

    const res = await axios.get(
      `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(query)}&key=${TENOR_KEY}&limit=10&media_filter=gif`,
      { timeout: 15000 }
    );

    const results = res.data?.results;
    if (!results?.length) {
      return sock.sendMessage(jid, {
        text: `❌ *No GIFs found for:* _${query}_`,
      }, { quoted: msg });
    }

    // Pick a random one from top 10
    const pick    = results[Math.floor(Math.random() * results.length)];
    const gifUrl  = pick.media_formats?.gif?.url || pick.media_formats?.tinygif?.url;
    const mp4Url  = pick.media_formats?.mp4?.url || pick.media_formats?.tinymp4?.url;

    if (!gifUrl && !mp4Url) {
      return sock.sendMessage(jid, {
        text: `❌ *Could not get GIF URL. Try a different query.*`,
      }, { quoted: msg });
    }

    // Send as video (GIF-like) for WhatsApp
    if (mp4Url) {
      await sock.sendMessage(jid, {
        video:    { url: mp4Url },
        mimetype: 'video/mp4',
        gifPlayback: true,
        caption:  `🎞️ *${pick.title || query}*\n_⚡ ${config.botName} · Tenor GIF_`,
      }, { quoted: msg });
    } else {
      // Fallback: send as image
      await sock.sendMessage(jid, {
        image:   { url: gifUrl },
        caption: `🎞️ *${pick.title || query}*\n_⚡ ${config.botName} · Tenor GIF_`,
      }, { quoted: msg });
    }

  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *GIF search failed.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

/**
 * ⚡ NovaSpark Mini v2.0.0 — Lyrics Search
 * .lyrics <song> - <artist>  OR  .lyrics <song name>
 * Uses lyrics.ovh free API (no key)
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const input = args.join(' ').trim();

  if (!input) {
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  🎶  L Y R I C S`, FTR, '',
        `❓ *Usage:*`,
        `  \`${config.prefix}lyrics <artist> - <song>\``,
        `  \`${config.prefix}lyrics <song name>\``,
        '',
        `💡 _Example: .lyrics Ed Sheeran - Shape of You_`,
        '', SEP, `_⚡ ${config.botName} · Search_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // Parse "artist - song" or treat whole input as song title
  let artist, title;
  if (input.includes(' - ')) {
    const parts = input.split(' - ');
    artist = parts[0].trim();
    title  = parts.slice(1).join(' - ').trim();
  } else {
    // No artist given — search by title only using a workaround
    artist = input;
    title  = input;
  }

  try {
    await sock.sendPresenceUpdate('composing', jid);
    await sock.sendMessage(jid, { react: { text: '🎶', key: msg.key } });

    const res = await axios.get(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
      { timeout: 15000 }
    );

    const lyricsRaw = res.data?.lyrics;
    if (!lyricsRaw) {
      return sock.sendMessage(jid, {
        text: `❌ *Lyrics not found.*\n_Try: .lyrics Ed Sheeran - Shape of You_`,
      }, { quoted: msg });
    }

    // Trim lyrics if too long for WhatsApp
    const lyrics = lyricsRaw.length > 3500 ? lyricsRaw.slice(0, 3500) + '\n\n_[Lyrics truncated — too long]_' : lyricsRaw;

    await sock.sendMessage(jid, {
      text: [
        HDR,
        `║  🎶  L Y R I C S`,
        FTR, '',
        `🎵 *${title}*`,
        artist !== title ? `👤 *${artist}*` : '',
        '', SEP, '',
        lyrics,
        '', SEP,
        `_⚡ ${config.botName} · Lyrics_`,
      ].filter(l => l !== undefined).join('\n'),
    }, { quoted: msg });

  } catch (e) {
    if (e.response?.status === 404) {
      return sock.sendMessage(jid, {
        text: `❌ *Lyrics not found for:* _${input}_\n\nTry with both artist and song: \`.lyrics Artist - Song\``,
      }, { quoted: msg });
    }
    await sock.sendMessage(jid, {
      text: `❌ *Lyrics search failed.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

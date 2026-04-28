/**
 * ⚡ NovaSpark Mini v2.0.0 — Movie / TV Search
 * .movie <title>  (aliases: .film .tv .series)
 * Uses OMDb API — free tier: 1000 req/day (key required via env var OMDB_API_KEY)
 * Falls back to a no-key endpoint if key is missing
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

const OMDB_KEY = process.env.OMDB_API_KEY || '';

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const query = args.join(' ').trim();

  if (!query) {
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  🎬  M O V I E / T V   S E A R C H`, FTR, '',
        `❓ *Usage:* \`${config.prefix}movie <title>\``,
        `💡 _Example: .movie Avengers Endgame_`,
        '',
        !OMDB_KEY ? `⚙️ _Set OMDB_API_KEY env var for best results (free at omdbapi.com)_` : '',
        '', SEP, `_⚡ ${config.botName} · Search_`,
      ].filter(l => l !== undefined).join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendPresenceUpdate('composing', jid);
    await sock.sendMessage(jid, { react: { text: '🎬', key: msg.key } });

    let data;

    if (OMDB_KEY) {
      // Official OMDb API
      const res = await axios.get(
        `https://www.omdbapi.com/?t=${encodeURIComponent(query)}&apikey=${OMDB_KEY}&plot=short`,
        { timeout: 15000 }
      );
      if (res.data?.Response === 'False') {
        return sock.sendMessage(jid, {
          text: `❌ *Movie/show not found:* _${query}_`,
        }, { quoted: msg });
      }
      data = res.data;
    } else {
      // Fallback: search via unofficial endpoint
      const res = await axios.get(
        `https://search.imdbot.workers.dev/?q=${encodeURIComponent(query)}`,
        { timeout: 15000 }
      );
      const hit = res.data?.description?.[0];
      if (!hit) {
        return sock.sendMessage(jid, {
          text: `❌ *Movie/show not found:* _${query}_\n\n_Tip: Add OMDB_API_KEY to your env vars (free at omdbapi.com) for better results._`,
        }, { quoted: msg });
      }
      data = {
        Title:    hit['#TITLE'],
        Year:     hit['#YEAR'],
        imdbID:   hit['#IMDB_ID'],
        Type:     hit['#TITLE_TYPE'] || 'movie',
        Poster:   hit['#IMG_POSTER'] || null,
        Actors:   '--',
        Genre:    '--',
        imdbRating: '--',
        Plot:     '--',
        Runtime:  '--',
        Director: '--',
      };
    }

    const lines = [
      HDR,
      `║  🎬  M O V I E / T V   I N F O`,
      FTR, '',
      `🎬 *${data.Title}* _(${data.Year})_`,
      data.Type ? `📺 *Type:* ${data.Type}` : '',
      data.Genre && data.Genre !== '--' ? `🎭 *Genre:* ${data.Genre}` : '',
      data.Runtime && data.Runtime !== '--' ? `⏱️ *Runtime:* ${data.Runtime}` : '',
      data.Director && data.Director !== '--' ? `🎥 *Director:* ${data.Director}` : '',
      data.Actors && data.Actors !== '--' ? `👥 *Stars:* ${data.Actors}` : '',
      data.imdbRating && data.imdbRating !== '--' ? `⭐ *IMDb:* ${data.imdbRating}/10` : '',
      data.Plot && data.Plot !== '--' ? `\n📝 *Plot:*\n${data.Plot}` : '',
      data.imdbID ? `\n🔗 https://www.imdb.com/title/${data.imdbID}/` : '',
      '', SEP,
      `_⚡ ${config.botName} · Movie Search_`,
    ].filter(l => l).join('\n');

    await sock.sendMessage(jid, { text: lines }, { quoted: msg });

  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *Movie search failed.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

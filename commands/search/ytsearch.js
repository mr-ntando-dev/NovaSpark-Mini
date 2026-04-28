/**
 * ⚡ NovaSpark Mini v2.0.0 — YouTube Search
 * .ytsearch <query>  (aliases: .yt .yts .youtube)
 * Returns top 5 results with titles, views, duration, URL
 * Uses yt-search (already a dependency)
 * By Dev-Ntando
 */
'use strict';

const yts    = require('yt-search');
const config = require('../../config');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

function fmt(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : `${m}:${String(s).padStart(2,'0')}`;
}

function fmtViews(n) {
  if (!n) return '?';
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const query = args.join(' ').trim();

  if (!query) {
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  🎬  Y O U T U B E   S E A R C H`, FTR, '',
        `❓ *Usage:* \`${config.prefix}ytsearch <query>\``,
        `💡 _Example: .ytsearch lofi hip hop mix_`,
        '', SEP, `_⚡ ${config.botName} · Search_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendPresenceUpdate('composing', jid);
    await sock.sendMessage(jid, { react: { text: '🔍', key: msg.key } });

    const results = await yts(query);
    const videos  = (results.videos || []).slice(0, 5);

    if (!videos.length) {
      return sock.sendMessage(jid, {
        text: `❌ *No results found for:* _${query}_`,
      }, { quoted: msg });
    }

    const lines = [
      HDR,
      `║  🎬  Y O U T U B E   S E A R C H`,
      FTR, '',
      `🔍 *Query:* ${query}`,
      `📊 *Top ${videos.length} results:*`, '',
    ];

    videos.forEach((v, i) => {
      lines.push(
        `${i + 1}. 🎥 *${v.title}*`,
        `   📺 _${v.author?.name || 'Unknown'}_`,
        `   ⏱️ ${fmt(v.seconds || 0)}  ·  👁️ ${fmtViews(v.views)} views`,
        `   🔗 ${v.url}`,
        '',
      );
    });

    lines.push(SEP, `_Use ${config.prefix}play or ${config.prefix}video to download ⚡_`);

    await sock.sendMessage(jid, { text: lines.join('\n') }, { quoted: msg });

  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *YouTube search failed.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

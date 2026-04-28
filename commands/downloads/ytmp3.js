/**
 * ⚡ NovaSpark Mini — YouTube Audio Downloader (Modded WA Edition)
 * .song / .play / .ytmp3
 * Search by name OR paste any YouTube URL — multi-API fallback
 * Ported from NovaSpark-Bot by Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const yts    = require('yt-search');
const config = require('../../config');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function normalizeYtUrl(raw) {
  try {
    const u = new URL(raw.trim());
    if (u.hostname === 'youtu.be') return 'https://www.youtube.com/watch?v=' + u.pathname.slice(1);
    if (u.pathname.startsWith('/shorts/')) return 'https://www.youtube.com/watch?v=' + u.pathname.split('/')[2];
    if (u.pathname.startsWith('/live/'))   return 'https://www.youtube.com/watch?v=' + u.pathname.split('/')[2];
    if (u.hostname.includes('music.youtube')) {
      const v = u.searchParams.get('v');
      if (v) return 'https://www.youtube.com/watch?v=' + v;
    }
    return raw.trim();
  } catch { return raw.trim(); }
}

async function tryApis(youtubeUrl) {
  const encoded = encodeURIComponent(youtubeUrl);
  const apis = [
    async () => {
      const r = await axios.get('https://eliteprotech-apis.zone.id/ytdown?url=' + encoded + '&format=mp3', { timeout: 30000, headers: { 'User-Agent': UA } });
      if (r.data?.success && r.data.downloadURL)
        return { download: r.data.downloadURL, title: r.data.title, thumb: null, duration: '--' };
      throw new Error('EliteProTech failed');
    },
    async () => {
      const r = await axios.get('https://ydl.ymcdn.org/api/v1/dl?url=' + encoded + '&format=mp3', { timeout: 30000, headers: { 'User-Agent': UA, Referer: 'https://eliteprotech-apis.zone.id/' } });
      if (r.data?.result?.download?.url)
        return { download: r.data.result.download.url, title: r.data.result.title, thumb: r.data.result.thumbnail || null, duration: r.data.result.duration || '--' };
      throw new Error('ymcdn failed');
    },
    async () => {
      const r = await axios.get('https://api.yupra.my.id/api/downloader/ytmp3?url=' + encoded, { timeout: 30000, headers: { 'User-Agent': UA } });
      if (r.data?.success && r.data.data?.download_url)
        return { download: r.data.data.download_url, title: r.data.data.title, thumb: r.data.data.thumbnail || null, duration: r.data.data.duration || '--' };
      throw new Error('Yupra failed');
    },
    async () => {
      const r = await axios.get('https://ytdl.vreden.web.id/api/v1/dl?url=' + encoded + '&format=mp3', { timeout: 30000, headers: { 'User-Agent': UA } });
      if (r.data?.result?.download?.url)
        return { download: r.data.result.download.url, title: r.data.result.title, thumb: r.data.result.thumbnail || null, duration: r.data.result.duration || '--' };
      throw new Error('vreden failed');
    },
  ];
  for (const fn of apis) {
    try { return await fn(); } catch {}
  }
  throw new Error('All YouTube MP3 APIs failed');
}

// ── Styled header/footer ──────────────────────────────────────────────────────
const HDR = '╔══〔 🎵 〕══════════════════════╗';
const FTR = '╚══〔 ⚡ 〕══════════════════════╝';
const SEP = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const query = args.join(' ').trim();

  if (!query) {
    return sock.sendMessage(jid, {
      text: [
        HDR,
        `║  🎵  *Y T   A U D I O*   ·   ${config.botName}`,
        FTR, ``,
        `❓ *Usage:*`,
        `  ╰┈➤ \`.song Bohemian Rhapsody\``,
        `  ╰┈➤ \`.song https://youtu.be/xxxxx\``,
        `  ╰┈➤ \`.play <song name>\``,
        ``,
        SEP,
        `_⚡ ${config.botName} · Downloads_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendMessage(jid, { react: { text: '🎵', key: msg.key } });
    await sock.sendPresenceUpdate('composing', jid);

    let videoUrl, title, thumb, duration;

    if (/youtu\.?be|youtube\.com/i.test(query)) {
      videoUrl = normalizeYtUrl(query);
      title    = 'Resolving...';
      try {
        const sr = await yts({ videoId: new URL(videoUrl).searchParams.get('v') || '' });
        title    = sr.title    || title;
        thumb    = sr.thumbnail?.url || null;
        duration = sr.timestamp || '--';
      } catch {}
    } else {
      const sr = await yts(query);
      const v  = sr.videos?.[0];
      if (!v) return sock.sendMessage(jid, { text: `❌ No results found for: _${query}_` }, { quoted: msg });
      videoUrl = v.url;
      title    = v.title;
      thumb    = v.thumbnail;
      duration = v.timestamp || '--';
    }

    const wait = await sock.sendMessage(jid, {
      text: `🎵 _Downloading audio..._\n▸ *${title}*\n_⏳ Please wait_`,
    }, { quoted: msg }).catch(() => null);

    const result = await tryApis(videoUrl);
    if (wait?.key) { try { await sock.sendMessage(jid, { delete: wait.key }); } catch {} }

    await sock.sendMessage(jid, {
      audio: { url: result.download },
      mimetype: 'audio/mpeg',
      ptt: false,
    }, { quoted: msg });

    await sock.sendMessage(jid, {
      text: [
        HDR,
        `║  🎵  *Y T   A U D I O*   ·   ${config.botName}`,
        FTR, ``,
        `▸ 🎶 *${result.title || title}*`,
        `▸ ⏱️ _${result.duration || duration}_`,
        ``,
        SEP,
        `_⚡ ${config.botName} · Downloads_`,
      ].join('\n'),
    }, { quoted: msg });

    await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } });
  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *Audio download failed*\n_${e.message}_`,
    }, { quoted: msg });
    await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } });
  }
};

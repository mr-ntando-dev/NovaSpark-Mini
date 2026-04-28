/**
 * ⚡ NovaSpark Mini — Facebook Video Downloader (Modded WA Edition)
 * .fb / .fbdl / .facebook
 * HD/SD quality — multi-API cascade
 * Ported from NovaSpark-Bot by Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const FB_PATTERNS = [
  /https?:\/\/(?:www\.|m\.)?facebook\.com\//,
  /https?:\/\/(?:www\.|m\.)?fb\.com\//,
  /https?:\/\/fb\.watch\//,
];

async function resolveUrl(url) {
  try {
    const r = await axios.get(url, { timeout: 10000, maxRedirects: 10, headers: { 'User-Agent': UA } });
    return r.request?.res?.responseUrl || r.request?.responseURL || url;
  } catch { return url; }
}

async function downloadFB(rawUrl) {
  const url = await resolveUrl(rawUrl);
  const enc = encodeURIComponent(url);

  try {
    const r = await axios.get('https://eliteprotech-apis.zone.id/fbdown?url=' + enc, { timeout: 25000, headers: { 'User-Agent': UA } });
    const d = r.data;
    if (d?.success && (d.hd || d.sd || d.downloadURL))
      return { hd: d.hd || null, sd: d.sd || d.downloadURL || null, title: d.title || 'Facebook Video' };
  } catch {}

  try {
    const r = await axios.get('https://api.siputzx.my.id/api/d/fb?url=' + enc, { timeout: 25000, headers: { 'User-Agent': UA } });
    const d = r.data;
    if (d?.status && d.data)
      return { hd: d.data.hd || null, sd: d.data.sd || d.data.url || null, title: d.data.title || 'Facebook Video' };
  } catch {}

  throw new Error('All Facebook APIs failed — video may be private or region-locked.');
}

// ── Styled header/footer ──────────────────────────────────────────────────────
const HDR = '╔══〔 📘 〕══════════════════════╗';
const FTR = '╚══〔 ⚡ 〕══════════════════════╝';
const SEP = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  const url = args.join(' ').trim();

  if (!url || !FB_PATTERNS.some(p => p.test(url))) {
    return sock.sendMessage(jid, {
      text: [
        HDR,
        `║  📘  *F A C E B O O K   D L*   ·   ${config.botName}`,
        FTR, ``,
        `❓ *Usage:* \`.fb <Facebook video URL>\``,
        SEP,
        `  ╰┈➤ _Supports: facebook.com, fb.watch, m.facebook.com_`,
        ``,
        `_⚡ ${config.botName} · Downloads_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendMessage(jid, { react: { text: '📥', key: msg.key } });
    await sock.sendPresenceUpdate('composing', jid);

    const wait = await sock.sendMessage(jid, {
      text: `📘 _Fetching Facebook video..._\n_⏳ Please wait_`,
    }, { quoted: msg }).catch(() => null);

    const data = await downloadFB(url);
    if (wait?.key) { try { await sock.sendMessage(jid, { delete: wait.key }); } catch {} }

    const videoUrl = data.hd || data.sd;
    const quality  = data.hd ? '🔷 HD Quality' : '🔹 SD Quality';

    await sock.sendMessage(jid, {
      video: { url: videoUrl },
      mimetype: 'video/mp4',
      caption: [
        HDR,
        `║  📘  *F A C E B O O K*   ·   ${config.botName}`,
        FTR, ``,
        `▸ 🎬 *${data.title}*`,
        `▸ ${quality}`,
        ``,
        SEP,
        `_⚡ ${config.botName} · Downloads_`,
      ].join('\n'),
    }, { quoted: msg });

    await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } });
  } catch (e) {
    await sock.sendMessage(jid, { text: `❌ *Facebook download failed*\n_${e.message}_` }, { quoted: msg });
    await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } });
  }
};

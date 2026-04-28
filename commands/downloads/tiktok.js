/**
 * ⚡ NovaSpark Mini — TikTok Downloader (Modded WA Edition)
 * .tiktok / .tt / .ttdl
 * No watermark | Video + audio | Multi-API cascade
 * Ported from NovaSpark-Bot by Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const TT_PATTERNS = [
  /https?:\/\/(?:www\.|vm\.|vt\.)?tiktok\.com\//,
  /https?:\/\/(?:www\.)?tiktok\.com\/@/,
  /https?:\/\/(?:www\.)?tiktok\.com\/t\//,
];

async function downloadTT(url) {
  const enc = encodeURIComponent(url);

  try {
    const r = await axios.get('https://api.siputzx.my.id/api/d/tiktok?url=' + enc, { timeout: 25000, headers: { 'User-Agent': UA } });
    const d = r.data;
    if (d?.status && d.data?.video)
      return { videoUrl: d.data.video, audioUrl: d.data.audio || null, title: d.data.title || 'TikTok Video' };
  } catch {}

  try {
    const r = await axios.get('https://tiklydown.eu.org/api/download?url=' + enc, { timeout: 25000, headers: { 'User-Agent': UA } });
    const d = r.data;
    if (d?.video?.noWatermark)
      return { videoUrl: d.video.noWatermark, audioUrl: null, title: d.title || 'TikTok Video' };
  } catch {}

  try {
    const r = await axios.get('https://eliteprotech-apis.zone.id/tiktokdown?url=' + enc, { timeout: 25000, headers: { 'User-Agent': UA } });
    const d = r.data;
    if (d?.success && (d.videoURL || d.downloadURL))
      return { videoUrl: d.videoURL || d.downloadURL, audioUrl: d.audioURL || null, title: d.title || 'TikTok Video' };
  } catch {}

  throw new Error('All TikTok APIs failed — link may be private or region-locked.');
}

// ── Styled header/footer ──────────────────────────────────────────────────────
const HDR = '╔══〔 🎵 〕══════════════════════╗';
const FTR = '╚══〔 ⚡ 〕══════════════════════╝';
const SEP = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  const url = args.join(' ').trim();

  if (!url || !TT_PATTERNS.some(p => p.test(url))) {
    return sock.sendMessage(jid, {
      text: [
        HDR,
        `║  🎵  *T I K T O K   D L*   ·   ${config.botName}`,
        FTR, ``,
        `❓ *Usage:* \`.tiktok <TikTok URL>\``,
        SEP,
        `  ╰┈➤ _Supports vm.tiktok.com, vt.tiktok.com_`,
        `  ╰┈➤ _No watermark · Video + Audio_`,
        ``,
        `_⚡ ${config.botName} · Downloads_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendMessage(jid, { react: { text: '📥', key: msg.key } });
    await sock.sendPresenceUpdate('composing', jid);

    const wait = await sock.sendMessage(jid, {
      text: `🎵 _Fetching TikTok video..._\n_⏳ No watermark · Please wait_`,
    }, { quoted: msg }).catch(() => null);

    const data = await downloadTT(url);

    if (wait?.key) { try { await sock.sendMessage(jid, { delete: wait.key }); } catch {} }

    await sock.sendMessage(jid, {
      video: { url: data.videoUrl },
      mimetype: 'video/mp4',
      caption: [
        HDR,
        `║  🎵  *T I K T O K   D L*   ·   ${config.botName}`,
        FTR, ``,
        `▸ 📌 *${data.title}*`,
        `▸ 🚫 _No Watermark_`,
        ``,
        SEP,
        `_⚡ ${config.botName} · Downloads_`,
      ].join('\n'),
    }, { quoted: msg });

    await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } });
  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *TikTok download failed*\n_${e.message}_`,
    }, { quoted: msg });
    await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } });
  }
};

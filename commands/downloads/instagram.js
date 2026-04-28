/**
 * ⚡ NovaSpark Mini — Instagram Downloader (Modded WA Edition)
 * .ig / .insta / .igdl / .reels
 * Photos, Reels, Videos, Carousels — multi-API cascade
 * Ported from NovaSpark-Bot by Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const fs     = require('fs');
const path   = require('path');
const os     = require('os');
const config = require('../../config');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const IG_PATTERNS = [
  /https?:\/\/(?:www\.)?instagram\.com\/p\//,
  /https?:\/\/(?:www\.)?instagram\.com\/reel\//,
  /https?:\/\/(?:www\.)?instagram\.com\/tv\//,
  /https?:\/\/(?:www\.)?instagram\.com\/stories\//,
];

function dedupeMedia(arr) {
  const seen = new Set();
  return arr.filter(m => { if (!m.url || seen.has(m.url)) return false; seen.add(m.url); return true; });
}

async function downloadIG(url) {
  const enc = encodeURIComponent(url);

  try {
    const r = await axios.get('https://api.siputzx.my.id/api/d/ig?url=' + enc, { timeout: 25000, headers: { 'User-Agent': UA } });
    if (r.data?.status && r.data.data?.length)
      return r.data.data.map(m => ({ url: m.url, type: m.type || 'video' }));
  } catch {}

  try {
    const r = await axios.get('https://eliteprotech-apis.zone.id/igdown?url=' + enc, { timeout: 25000, headers: { 'User-Agent': UA } });
    const d = r.data;
    if (d?.success && d.data?.length)
      return d.data.map(m => ({ url: m.url || m.downloadURL, type: m.type || 'video' }));
    if (d?.success && d.downloadURL)
      return [{ url: d.downloadURL, type: 'video' }];
  } catch {}

  throw new Error('All Instagram APIs failed — post may be private or deleted.');
}

// ── Styled header/footer ──────────────────────────────────────────────────────
const HDR = '╔══〔 📸 〕══════════════════════╗';
const FTR = '╚══〔 ⚡ 〕══════════════════════╝';
const SEP = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  const url = args.join(' ').trim();

  if (!url || !IG_PATTERNS.some(p => p.test(url))) {
    return sock.sendMessage(jid, {
      text: [
        HDR,
        `║  📸  *I N S T A G R A M   D L*   ·   ${config.botName}`,
        FTR, ``,
        `❓ *Usage:* \`.ig <Instagram URL>\``,
        SEP,
        `  ╰┈➤ _Posts, Reels, Videos, Carousels_`,
        ``,
        `_⚡ ${config.botName} · Downloads_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendMessage(jid, { react: { text: '📥', key: msg.key } });
    await sock.sendPresenceUpdate('composing', jid);

    const wait = await sock.sendMessage(jid, {
      text: `📸 _Fetching Instagram media..._\n_⏳ Please wait_`,
    }, { quoted: msg }).catch(() => null);

    const mediaList = await downloadIG(url);
    const unique    = dedupeMedia(mediaList);

    if (wait?.key) { try { await sock.sendMessage(jid, { delete: wait.key }); } catch {} }
    if (!unique.length) return sock.sendMessage(jid, { text: '❌ No media found — the post might be private.' }, { quoted: msg });

    let sent = 0;
    for (const media of unique.slice(0, 10)) {
      const isVideo = media.type === 'video' || /\.(mp4|mov|webm)$/i.test(media.url) || media.url.includes('video');
      try {
        if (isVideo) {
          const tmpFile = path.join(os.tmpdir(), 'ns_ig_' + Date.now() + '_' + sent + '.mp4');
          const dl = await axios.get(media.url, { responseType: 'arraybuffer', timeout: 60000, headers: { 'User-Agent': UA }, maxRedirects: 10 });
          fs.writeFileSync(tmpFile, Buffer.from(dl.data));
          await sock.sendMessage(jid, {
            video: fs.readFileSync(tmpFile),
            mimetype: 'video/mp4',
            caption: sent === 0 ? [
              HDR, `║  📸  *I N S T A G R A M*   ·   ${config.botName}`, FTR, ``,
              `▸ 🎬 _Video downloaded_`, ``, SEP, `_⚡ ${config.botName} · Downloads_`,
            ].join('\n') : '',
          }, { quoted: msg });
          fs.unlink(tmpFile, () => {});
        } else {
          await sock.sendMessage(jid, {
            image: { url: media.url },
            caption: sent === 0 ? [
              HDR, `║  📸  *I N S T A G R A M*   ·   ${config.botName}`, FTR, ``,
              `▸ 🖼️ _Photo downloaded_`, ``, SEP, `_⚡ ${config.botName} · Downloads_`,
            ].join('\n') : '',
          }, { quoted: msg });
        }
        sent++;
      } catch {}
    }

    await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } });
  } catch (e) {
    await sock.sendMessage(jid, { text: `❌ *Instagram download failed*\n_${e.message}_` }, { quoted: msg });
    await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } });
  }
};

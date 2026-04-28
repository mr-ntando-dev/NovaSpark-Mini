/**
 * ⚡ NovaSpark Mini — Pinterest Downloader (Modded WA Edition)
 * .pinterest / .pin / .pindl
 * Images & videos — multi-API cascade
 * Ported from NovaSpark-Bot by Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const PIN_PATTERNS = [
  /https?:\/\/(?:www\.)?pinterest\.com\/pin\//,
  /https?:\/\/(?:www\.)?pinterest\.[a-z]{2,3}\/pin\//,
  /https?:\/\/pin\.it\//,
];

async function downloadPin(url) {
  const enc = encodeURIComponent(url);

  try {
    const r = await axios.get('https://api.siputzx.my.id/api/d/pinterest?url=' + enc, { timeout: 20000, headers: { 'User-Agent': UA } });
    const d = r.data;
    if (d?.status && d.data?.url)
      return { url: d.data.url, type: d.data.type || 'image', title: d.data.title || 'Pinterest Media' };
  } catch {}

  try {
    const r = await axios.get('https://eliteprotech-apis.zone.id/pinterestdown?url=' + enc, { timeout: 20000, headers: { 'User-Agent': UA } });
    const d = r.data;
    if (d?.success && (d.url || d.downloadURL))
      return { url: d.url || d.downloadURL, type: d.type || 'image', title: d.title || 'Pinterest Media' };
  } catch {}

  throw new Error('All Pinterest APIs failed — link may be invalid or region-locked.');
}

// ── Styled header/footer ──────────────────────────────────────────────────────
const HDR = '╔══〔 📌 〕══════════════════════╗';
const FTR = '╚══〔 ⚡ 〕══════════════════════╝';
const SEP = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  const url = args.join(' ').trim();

  if (!url || !PIN_PATTERNS.some(p => p.test(url))) {
    return sock.sendMessage(jid, {
      text: [
        HDR,
        `║  📌  *P I N T E R E S T   D L*   ·   ${config.botName}`,
        FTR, ``,
        `❓ *Usage:* \`.pin <Pinterest URL>\``,
        SEP,
        `  ╰┈➤ _Supports: pinterest.com/pin/, pin.it/_`,
        `  ╰┈➤ _Images & Videos_`,
        ``,
        `_⚡ ${config.botName} · Downloads_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendMessage(jid, { react: { text: '📥', key: msg.key } });
    await sock.sendPresenceUpdate('composing', jid);

    const wait = await sock.sendMessage(jid, {
      text: `📌 _Fetching Pinterest media..._\n_⏳ Please wait_`,
    }, { quoted: msg }).catch(() => null);

    const data = await downloadPin(url);
    if (wait?.key) { try { await sock.sendMessage(jid, { delete: wait.key }); } catch {} }

    const isVideo = data.type === 'video' || /\.(mp4|mov|webm)$/i.test(data.url);

    if (isVideo) {
      await sock.sendMessage(jid, {
        video: { url: data.url },
        mimetype: 'video/mp4',
        caption: [
          HDR, `║  📌  *P I N T E R E S T*   ·   ${config.botName}`, FTR, ``,
          `▸ 🎬 *${data.title}*`, ``, SEP, `_⚡ ${config.botName} · Downloads_`,
        ].join('\n'),
      }, { quoted: msg });
    } else {
      await sock.sendMessage(jid, {
        image: { url: data.url },
        caption: [
          HDR, `║  📌  *P I N T E R E S T*   ·   ${config.botName}`, FTR, ``,
          `▸ 🖼️ *${data.title}*`, ``, SEP, `_⚡ ${config.botName} · Downloads_`,
        ].join('\n'),
      }, { quoted: msg });
    }

    await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } });
  } catch (e) {
    await sock.sendMessage(jid, { text: `❌ *Pinterest download failed*\n_${e.message}_` }, { quoted: msg });
    await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } });
  }
};

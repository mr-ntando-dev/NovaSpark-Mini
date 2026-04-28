/**
 * ⚡ NovaSpark Mini v2.0.0 — Wikipedia Search
 * .wiki <query>  (aliases: .wikipedia .wp)
 * Uses Wikipedia REST API (no key)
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
  const query = args.join(' ').trim();

  if (!query) {
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  📚  W I K I P E D I A`, FTR, '',
        `❓ *Usage:* \`${config.prefix}wiki <topic>\``,
        `💡 _Example: .wiki Black holes_`,
        '', SEP, `_⚡ ${config.botName} · Search_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendPresenceUpdate('composing', jid);
    await sock.sendMessage(jid, { react: { text: '📖', key: msg.key } });

    // Search for page title
    const search = await axios.get(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=1`,
      { timeout: 15000 }
    );
    const hit = search.data?.query?.search?.[0];
    if (!hit) {
      return sock.sendMessage(jid, {
        text: `❌ *No Wikipedia article found for:* _${query}_`,
      }, { quoted: msg });
    }

    const title = hit.title;

    // Get article summary
    const summary = await axios.get(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
      { timeout: 15000 }
    );
    const data    = summary.data;
    const extract = data.extract || data.description || 'No summary available.';

    // Trim to ~800 chars
    const short = extract.length > 800 ? extract.slice(0, 800) + '...' : extract;

    await sock.sendMessage(jid, {
      text: [
        HDR,
        `║  📚  W I K I P E D I A`,
        FTR, '',
        `📖 *${data.title || title}*`,
        data.description ? `_${data.description}_` : '',
        '',
        short,
        '',
        `🔗 ${data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`}`,
        '', SEP, `_⚡ ${config.botName} · Wikipedia_`,
      ].filter(l => l !== undefined).join('\n'),
    }, { quoted: msg });

  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *Wikipedia search failed.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

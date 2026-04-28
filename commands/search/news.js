/**
 * ⚡ NovaSpark Mini v2.0.0 — News Search
 * .news [topic]  — latest news headlines (or on a topic)
 * .news zim      — Zimbabwe-specific shortcut
 * Uses GNews free API (100 req/day free, key via GNEWS_API_KEY env)
 * Falls back to RSS if no key
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

const GNEWS_KEY = process.env.GNEWS_API_KEY || '';

// GNews country shortcuts
const COUNTRY_MAP = {
  zim: 'zw', zimbabwe: 'zw',
  sa: 'za', 'south africa': 'za',
  us: 'us', usa: 'us',
  uk: 'gb', england: 'gb',
  ng: 'ng', nigeria: 'ng',
  ke: 'ke', kenya: 'ke',
};

module.exports = async (sock, msg, args) => {
  const jid   = msg.key.remoteJid;
  const input = args.join(' ').trim();

  try {
    await sock.sendPresenceUpdate('composing', jid);
    await sock.sendMessage(jid, { react: { text: '📰', key: msg.key } });

    let articles = [];
    let label    = input || 'Top Headlines';

    if (GNEWS_KEY) {
      // GNews API
      const country = COUNTRY_MAP[input.toLowerCase()];
      let url;
      if (country) {
        label = `Top Headlines — ${input.toUpperCase()}`;
        url   = `https://gnews.io/api/v4/top-headlines?country=${country}&lang=en&max=5&apikey=${GNEWS_KEY}`;
      } else if (input) {
        url   = `https://gnews.io/api/v4/search?q=${encodeURIComponent(input)}&lang=en&max=5&apikey=${GNEWS_KEY}`;
      } else {
        url   = `https://gnews.io/api/v4/top-headlines?lang=en&max=5&apikey=${GNEWS_KEY}`;
      }
      const res = await axios.get(url, { timeout: 15000 });
      articles  = res.data?.articles || [];

    } else {
      // Fallback: BBC RSS feed (no key needed)
      const feedUrl = input
        ? `https://feeds.bbci.co.uk/news/rss.xml`
        : `https://feeds.bbci.co.uk/news/rss.xml`;

      const rssRes = await axios.get(feedUrl, { timeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0' } });
      const rss    = rssRes.data;
      const items  = [...rss.matchAll(/<item>[\s\S]*?<\/item>/g)].slice(0, 5);

      articles = items.map(m => {
        const t    = (m[0].match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || m[0].match(/<title>(.*?)<\/title>/))?.[1] || '';
        const desc = (m[0].match(/<description><!\[CDATA\[(.*?)\]\]><\/description>/) || m[0].match(/<description>(.*?)<\/description>/))?.[1] || '';
        const link = (m[0].match(/<link>(.*?)<\/link>/))?.[1] || '';
        return { title: t, description: desc.replace(/<[^>]+>/g, '').slice(0, 120), url: link, source: { name: 'BBC News' } };
      });
      label = input ? `${input} — BBC` : 'Top Headlines — BBC';
    }

    if (!articles.length) {
      return sock.sendMessage(jid, {
        text: `❌ *No news found* for _${input || 'top headlines'}_.\n\nTry a different topic or add GNEWS_API_KEY.`,
      }, { quoted: msg });
    }

    const lines = [
      HDR,
      `║  📰  N E W S`,
      FTR, '',
      `📢 *${label}*`, '',
    ];

    articles.forEach((a, i) => {
      lines.push(
        `${i + 1}. 📌 *${a.title}*`,
        a.description ? `   _${a.description.trim()}_` : '',
        a.source?.name ? `   📡 ${a.source.name}` : '',
        `   🔗 ${a.url}`,
        '',
      );
    });

    lines.push(SEP);
    if (!GNEWS_KEY) lines.push(`_💡 Set GNEWS_API_KEY env var for more sources (gnews.io)_`);
    lines.push(`_⚡ ${config.botName} · News_`);

    await sock.sendMessage(jid, { text: lines.filter(l => l !== undefined).join('\n') }, { quoted: msg });

  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *News fetch failed.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

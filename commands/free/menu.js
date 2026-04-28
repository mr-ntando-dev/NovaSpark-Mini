/**
 * ⚡ NovaSpark Mini — NEON-MD Style Menu
 * Time-based greeting, tree-style borders, categorised sections.
 * By Dev-Ntando
 */
'use strict';

const config = require('../../config');

function getGreeting() {
  const tz   = config.timezone || 'Africa/Harare';
  const hour = new Date(new Date().toLocaleString('en-US', { timeZone: tz })).getHours();
  if (hour >= 5  && hour < 12) return '🌅 Good Morning';
  if (hour >= 12 && hour < 17) return '☀️ Good Afternoon';
  if (hour >= 17 && hour < 21) return '🌆 Good Evening';
  return '🌙 Good Night';
}

module.exports = async (sock, msg, args) => {
  const jid     = msg.key.remoteJid;
  const sender  = (msg.key.participant || msg.key.remoteJid).split('@')[0].split(':')[0];
  const P       = config.prefix || '.';
  const greeting = getGreeting();

  // uptime
  const up    = process.uptime();
  const upStr = `${Math.floor(up/3600)}h ${Math.floor((up%3600)/60)}m ${Math.floor(up%60)}s`;

  // memory
  const memMB = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);

  // date/time
  const now = new Date().toLocaleString('en-ZA', {
    timeZone: config.timezone || 'Africa/Harare',
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });

  // ── Border helpers ─────────────────────────────────────────────────────────
  const TOP  = '╔' + '═'.repeat(34) + '╗';
  const MID  = '╠' + '═'.repeat(34) + '╣';
  const BOT  = '╚' + '═'.repeat(34) + '╝';
  const DIV  = '┄'.repeat(34);
  const SEP  = '━'.repeat(34);
  const c    = cmd => `  ╰┈➤ *${P}${cmd}*`;
  const sec  = (emo, title) => `\n${emo} *${title}*\n${DIV}`;

  const subArg = (args[0] || '').toLowerCase();

  // ── Category-specific menus ────────────────────────────────────────────────
  if (subArg === 'ai') {
    return sock.sendMessage(jid, { text: [
      TOP,
      '║  🤖  A I   C O M M A N D S',
      BOT,
      c('ask <question>    — Ask AI anything'),
      c('ai <question>     — Alias for .ask'),
      c('chat <message>    — Casual AI chat'),
      '',
      `_Use ${P}menu for full menu_`,
    ].join('\n') }, { quoted: msg });
  }

  if (subArg === 'tools') {
    return sock.sendMessage(jid, { text: [
      TOP,
      '║  🔧  T O O L S',
      BOT,
      c('qr <text>         — Generate QR code'),
      c('fact              — Random fun fact'),
      c('joke              — Random joke'),
      c('quote             — Motivational quote'),
      c('ping              — Check bot latency'),
      '',
      `_Use ${P}menu for full menu_`,
    ].join('\n') }, { quoted: msg });
  }

  if (subArg === 'group') {
    return sock.sendMessage(jid, { text: [
      TOP,
      '║  🛡️  G R O U P   C O M M A N D S',
      BOT,
      c('antilink on/off   — Block WA group links'),
      c('welcome on/off    — Welcome new members'),
      c('kick @user        — Remove from group'),
      c('mute              — Mute group (admins only)'),
      c('unmute            — Unmute group'),
      c('tagall [msg]      — Tag all members'),
      c('groupinfo         — Group statistics'),
      '',
      `_Use ${P}menu for full menu_`,
    ].join('\n') }, { quoted: msg });
  }

  if (subArg === 'owner') {
    return sock.sendMessage(jid, { text: [
      TOP,
      '║  👑  O W N E R   C O M M A N D S',
      BOT,
      c('botstats          — Bot runtime stats'),
      c('broadcast <msg>   — Send to all groups'),
      '',
      `_Use ${P}menu for full menu_`,
    ].join('\n') }, { quoted: msg });
  }

  // ── Main menu ─────────────────────────────────────────────────────────────
  const text = [
    TOP,
    `║  ⚡  N O V A S P A R K   M I N I  ⚡`,
    `║     v${config.botVersion}  ·  By Dev-Ntando`,
    MID,
    `║  ${greeting}!`,
    BOT,
    '',
    `> 👤 *+${sender}*`,
    `> 🕐 ${now}`,
    `> ⏱️ Uptime: *${upStr}*  ·  💾 *${memMB} MB*`,
    SEP,

    sec('🤖', 'A I   C O M M A N D S'),
    c('ask <question>'),
    c('ai <question>'),
    c('chat <message>'),

    SEP,
    sec('🔧', 'T O O L S   &   U T I L I T I E S'),
    c('qr <text>'),
    c('fact'),
    c('joke'),
    c('quote'),
    c('ping'),

    SEP,
    sec('🛡️', 'G R O U P   M A N A G E M E N T'),
    c('antilink on/off'),
    c('welcome on/off'),
    c('kick @user'),
    c('mute  /  unmute'),
    c('tagall [message]'),
    c('groupinfo'),

    SEP,
    sec('👑', 'O W N E R   C O M M A N D S'),
    c('botstats'),
    c('broadcast <message>'),

    SEP,
    '',
    `> 📌 Prefix: *${P}*  ·  Bot: *${config.botName}*`,
    `> 📂 ${P}menu ai  ·  ${P}menu tools  ·  ${P}menu group  ·  ${P}menu owner`,
    '',
    `_⚡ NovaSpark Mini v${config.botVersion} · Dev-Ntando_`,
  ].join('\n');

  await sock.sendMessage(jid, { text }, { quoted: msg });
};

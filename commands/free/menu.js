/**
 * ⚡ NovaSpark Mini v2.0.0 — Premium Menu
 * .menu / .help / .cmds [category]
 * Categories: ai, tools, group, owner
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
  const jid      = msg.key.remoteJid;
  const sender   = (msg.key.participant || msg.key.remoteJid).split('@')[0].split(':')[0];
  const P        = config.prefix;
  const greeting = getGreeting();
  const up       = process.uptime();
  const upStr    = `${Math.floor(up/3600)}h ${Math.floor((up%3600)/60)}m ${Math.floor(up%60)}s`;
  const memMB    = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
  const now      = new Date().toLocaleString('en-ZA', {
    timeZone: config.timezone || 'Africa/Harare',
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });

  const TOP  = '╔' + '═'.repeat(36) + '╗';
  const MID  = '╠' + '═'.repeat(36) + '╣';
  const BOT  = '╚' + '═'.repeat(36) + '╝';
  const SEP  = '┄'.repeat(36);
  const LINE = '━'.repeat(36);
  const c    = (cmd, desc) => `  ╰┈➤ *${P}${cmd}*${desc ? `  — _${desc}_` : ''}`;
  const sec  = (emo, title) => `\n${emo} *${title}*\n${SEP}`;

  const sub = (args[0] || '').toLowerCase();

  // ── Submenu: AI ──────────────────────────────────────────────────────────────
  if (sub === 'ai') {
    return sock.sendMessage(jid, { text: [
      TOP,
      `║  🤖  A I   C O M M A N D S`,
      BOT, '',
      c('ask <question>',  'Ask AI anything'),
      c('ai <question>',   'Alias for .ask'),
      c('chat <message>',  'Casual conversation'),
      c('gpt <question>',  'GPT-style response'),
      '',
      `_${P}menu to return to main menu_`,
    ].join('\n') }, { quoted: msg });
  }

  // ── Submenu: Tools ────────────────────────────────────────────────────────────
  if (sub === 'tools') {
    return sock.sendMessage(jid, { text: [
      TOP,
      `║  🔧  T O O L S   &   U T I L S`,
      BOT, '',
      c('ping',              'Bot latency & uptime'),
      c('calc <expr>',       'Calculator'),
      c('toss',              'Flip a coin'),
      c('8ball <question>',  'Magic 8-ball'),
      c('time [zone]',       'Current time'),
      c('weather <city>',    'Live weather'),
      c('fact',              'Random fun fact'),
      c('joke',              'Random joke'),
      c('quote',             'Motivational quote'),
      c('define <word>',     'Dictionary lookup'),
      c('tr <lang> <text>',  'Translate text'),
      c('qr <text>',         'Generate QR code'),
      '',
      `_${P}menu to return to main menu_`,
    ].join('\n') }, { quoted: msg });
  }

  // ── Submenu: Downloads ────────────────────────────────────────────────────────
  if (sub === 'dl' || sub === 'downloads' || sub === 'download') {
    return sock.sendMessage(jid, { text: [
      TOP,
      `║  📥  D O W N L O A D S`,
      BOT, '',
      c('tiktok <url>',   'TikTok video (no watermark)'),
      c('tt <url>',       'Alias for tiktok'),
      c('song <name/url>','YouTube audio (MP3)'),
      c('play <name/url>','Alias for song'),
      c('video <name/url>','YouTube video (MP4)'),
      c('ytvideo <url>',  'Alias for video'),
      c('ig <url>',       'Instagram posts/reels/stories'),
      c('fb <url>',       'Facebook video HD/SD'),
      c('pin <url>',      'Pinterest image/video'),
      '',
      `💡 _Or just paste any link — bot auto-downloads it!_`,
      '',
      `_${P}menu to return to main menu_`,
    ].join('\n') }, { quoted: msg });
  }

  // ── Submenu: Group ────────────────────────────────────────────────────────────
  if (sub === 'group') {
    return sock.sendMessage(jid, { text: [
      TOP,
      `║  🛡️  G R O U P   C O M M A N D S`,
      BOT, '',
      c('antilink on/off',     'Block WA group links'),
      c('antiword on/off',     'Filter bad language'),
      c('welcome on/off',      'Welcome new members'),
      c('goodbye on/off',      'Goodbye messages'),
      c('setwelcome <msg>',    'Custom welcome message'),
      c('rules',               'Show group rules'),
      c('setrules <rules>',    'Set group rules'),
      c('kick @user',          'Remove a member'),
      c('promote @user',       'Make someone admin'),
      c('demote @user',        'Remove admin rights'),
      c('mute',                'Mute the group'),
      c('unmute',              'Unmute the group'),
      c('tagall [msg]',        'Mention all members'),
      c('groupinfo',           'Group statistics'),
      c('warn @user [reason]', 'Issue a warning'),
      c('warnings @user',      'Check warnings'),
      c('resetwarn @user',     'Clear user warnings'),
      c('clearwarn',           'Clear all warnings'),
      '',
      `_${P}menu to return to main menu_`,
    ].join('\n') }, { quoted: msg });
  }

  // ── Submenu: Owner ────────────────────────────────────────────────────────────
  if (sub === 'owner') {
    return sock.sendMessage(jid, { text: [
      TOP,
      `║  👑  O W N E R   C O M M A N D S`,
      BOT, '',
      c('botstats',         'Full runtime stats'),
      c('broadcast <msg>', 'Send to all groups'),
      c('bc <msg>',        'Alias for broadcast'),
      c('botowner',        'Bot owner info'),
      c('setname <name>',  'Change bot display name'),
      c('shutdown',        'Power off the bot'),
      c('waprotect on|off','🛡️ Toggle WA protection'),
      c('lock',            '🔒 Enable WA protection'),
      c('unlock',          '🔓 Disable WA protection'),
      '',
      `_${P}menu to return to main menu_`,
    ].join('\n') }, { quoted: msg });
  }

  // ── Main Menu ─────────────────────────────────────────────────────────────────
  const text = [
    TOP,
    `║  ⚡  N O V A S P A R K   M I N I  v${config.botVersion}  ⚡`,
    `║        By Dev-Ntando`,
    MID,
    `║  ${greeting}, *+${sender}*!`,
    BOT,
    '',
    `> 🕐 ${now}`,
    `> ⏱️ Uptime: *${upStr}*   💾 *${memMB} MB*`,
    LINE,

    sec('🤖', 'A I'),
    c('ask / ai / chat / gpt'),

    sec('🔧', 'T O O L S   &   U T I L I T I E S'),
    c('ping'),
    c('calc   toss   8ball'),
    c('time   weather'),
    c('fact   joke   quote'),
    c('define   tr   qr'),

    sec('📥', 'D O W N L O A D S'),
    c('tiktok / tt'),
    c('song / play / ytmp3'),
    c('video / ytvideo / ytmp4'),
    c('ig / insta / igdl / reels'),
    c('fb / fbdl / facebook'),
    c('pin / pindl / pinterest'),
    `  ╰┈➤ _💡 Or just paste any link — auto-downloads!_`,

    sec('🛡️', 'G R O U P   M A N A G E M E N T'),
    c('antilink   antiword'),
    c('welcome   goodbye   setwelcome'),
    c('rules   setrules'),
    c('kick   promote   demote'),
    c('mute   unmute   tagall'),
    c('groupinfo'),
    c('warn   warnings   resetwarn   clearwarn'),

    sec('👑', 'O W N E R'),
    c('botstats   broadcast   bc'),
    c('botowner   setname   shutdown'),

    LINE,
    '',
    `📌 *Prefix:* \`${P}\`   *Bot:* ${config.botName}`,
    `📂 ${P}menu ai  ·  ${P}menu dl  ·  ${P}menu tools  ·  ${P}menu group  ·  ${P}menu owner`,
    '',
    `_⚡ NovaSpark Mini v${config.botVersion} — Dev-Ntando_`,
  ].join('\n');

  await sock.sendMessage(jid, { text }, { quoted: msg });
};

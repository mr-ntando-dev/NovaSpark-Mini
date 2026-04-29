/**
 * ⚡ NovaSpark Mini v3.0.0 — CYBER-MD Menu
 * Multi-User Server edition. Image banner + vCard fake-quote.
 * By Dev-Ntando
 */
'use strict';

const fs     = require('fs');
const path   = require('path');
const config = require('../../config');

// ── Time greeting ─────────────────────────────────────────────────────────────
function greeting() {
  const h = new Date(new Date().toLocaleString('en-US', { timeZone: config.timezone || 'Africa/Harare' })).getHours();
  if (h >= 5  && h < 12) return '🌅 Good Morning';
  if (h >= 12 && h < 17) return '☀️ Good Afternoon';
  if (h >= 17 && h < 21) return '🌆 Good Evening';
  return '🌙 Good Night';
}

// ── CYBER-MD border set ───────────────────────────────────────────────────────
const T  = '┏' + '━'.repeat(34) + '┓';
const B  = '┗' + '━'.repeat(34) + '┛';
const TM = '┣' + '━'.repeat(34) + '┫';
const V  = '┃';
const SL = '·─·─·─·─·─·─·─·─·─·─·─·─·─·─·─·─';
const DS = '══════════════════════════════════';

// ── Section & command helpers ─────────────────────────────────────────────────
const sec = (icon, name) => `\n${icon} *〔 ${name} 〕*\n${SL}`;
const row = (P, main, alias, desc) =>
  `  ❯ *${P}${main}*${alias ? `  _[${alias}]_` : ''}${desc ? `\n     ↳ _${desc}_` : ''}`;
const pill = (P, txt) => `  ❯ *${P}${txt}*`;

module.exports = async (sock, msg, args) => {
  const jid    = msg.key.remoteJid;
  const sender = (msg.key.participant || msg.key.remoteJid).split('@')[0].split(':')[0];
  const P      = config.prefix;
  const sub    = (args[0] || '').toLowerCase();
  const up     = process.uptime();
  const upStr  = `${Math.floor(up/3600)}h ${Math.floor((up%3600)/60)}m ${Math.floor(up%60)}s`;
  const memMB  = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
  const now    = new Date().toLocaleString('en-ZA', {
    timeZone: config.timezone || 'Africa/Harare',
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });

  // ── vCard fake-quote (NEON-MD style sender display) ───────────────────────────
  const fakeQuote = {
    key: { fromMe: false, participant: '0@s.whatsapp.net', remoteJid: 'status@broadcast' },
    message: {
      contactMessage: {
        displayName: config.botName || 'NovaSpark Mini',
        vcard: [
          'BEGIN:VCARD', 'VERSION:3.0',
          `FN:${config.botName || 'NovaSpark Mini'}`,
          `ORG:⚡ NovaSpark Mini;`,
          `TEL;type=CELL;type=VOICE;waid=${config.ownerNumber[0] || '263786831091'}:+${config.ownerNumber[0] || '263786831091'}`,
          'END:VCARD',
        ].join('\n'),
      },
    },
  };

  // ── Submenus ──────────────────────────────────────────────────────────────────
  if (sub === 'ai') {
    return sock.sendMessage(jid, { text: [
      T, `${V}  🤖  *A I   C O M M A N D S*`, `${V}  ⚡ ${config.botName} v${config.botVersion}`, B, '',
      `  🧠 *〔 CHAT AI 〕*`, SL,
      row(P, 'ask <question>',   'ai · chat · gpt',   'Ask Nova AI anything'),
      '',
      `  🎨 *〔 IMAGE AI 〕*`, SL,
      row(P, 'imagine <prompt>', 'img · art · draw',   'Generate AI image from text'),
      '',
      `  👁️ *〔 VISION AI 〕*`, SL,
      row(P, 'caption',          'desc · vision',      'AI describes a sent/quoted image'),
      '',
      `  🎙️ *〔 VOICE AI 〕*`, SL,
      row(P, 'voice <text>',     'tts · speak · say',  'Convert text to voice note'),
      '',
      `  📝 *〔 SUMMARIZE AI 〕*`, SL,
      row(P, 'tldr <text>',      'summarize · sum',    'Summarize long text / quote'),
      '',
      `  🔥 *〔 FUN AI 〕*`, SL,
      row(P, 'roast @user',      'burn',               'AI roasts a tagged person'),
      '',
      `  💡 _Send an image with ${P}caption as caption for vision!_`,
      '', DS,
      `_← ${P}menu  ·  ${P}menu dl  ·  ${P}menu tools_`,
    ].join('\n') }, { quoted: msg });
  }

  if (sub === 'dl' || sub === 'downloads' || sub === 'download') {
    return sock.sendMessage(jid, { text: [
      T, `${V}  📥  *D O W N L O A D S*`, `${V}  ⚡ ${config.botName} v${config.botVersion}`, B, '',
      row(P, 'tiktok <url>',     'tt · ttdl',           'TikTok no-watermark video'),
      row(P, 'song <name/url>',  'play · ytmp3',         'YouTube audio MP3'),
      row(P, 'video <name/url>', 'ytmp4 · ytvideo',      'YouTube video MP4'),
      row(P, 'ig <url>',         'insta · igdl · reels', 'Instagram posts and reels'),
      row(P, 'fb <url>',         'fbdl · facebook',      'Facebook video HD/SD'),
      row(P, 'pin <url>',        'pindl · pinterest',    'Pinterest image/video'),
      '', `  ⚡ _Or just paste any link — auto-downloaded!_`, '', DS,
      `_← ${P}menu  ·  ${P}menu ai  ·  ${P}menu group_`,
    ].join('\n') }, { quoted: msg });
  }

  if (sub === 'tools') {
    return sock.sendMessage(jid, { text: [
      T, `${V}  🔧  *T O O L S   &   U T I L I T I E S*`, `${V}  ⚡ ${config.botName} v${config.botVersion}`, B, '',
      row(P, 'ping',              '',              'Bot latency and uptime'),
      row(P, 'calc <expr>',       '',              'Calculator'),
      row(P, 'toss',              '',              'Flip a coin'),
      row(P, 'dice [NdS]',        'roll',          'Roll dice  e.g. 2d6'),
      row(P, '8ball <q>',         'eightball',     'Magic 8-ball'),
      row(P, 'time [zone]',       '',              'Current time'),
      row(P, 'weather <city>',    '',              'Live weather'),
      row(P, 'fact',              '',              'Random fun fact'),
      row(P, 'joke',              '',              'Random joke'),
      row(P, 'quote',             '',              'Motivational quote'),
      row(P, 'define <word>',     '',              'Dictionary lookup'),
      row(P, 'tr <lang> <text>',  'translate',     'Translate text'),
      row(P, 'qr <text>',         '',              'Generate QR code'),
      row(P, 'password [len]',    'pass · genpass','Secure password generator'),
      row(P, 'reverse <text>',    'rev · flip',    'Reverse / flip / zalgo text'),
      row(P, 'fancy <text>',      'aesthetic · font','Fancy Unicode text styles'),
      row(P, 'sticker',           's',             'Convert image/video → sticker'),
      row(P, 'toimage',           'toimg',         'Convert sticker → image'),
      '', DS, `_← ${P}menu  ·  ${P}menu dl  ·  ${P}menu group_`,
    ].join('\n') }, { quoted: msg });
  }

  if (sub === 'group') {
    return sock.sendMessage(jid, { text: [
      T, `${V}  🛡️  *G R O U P   M A N A G E M E N T*`, `${V}  ⚡ ${config.botName} v${config.botVersion}`, B, '',
      row(P, 'antilink on/off',      '', 'Block WhatsApp group links'),
      row(P, 'antiword on/off',      '', 'Filter banned words'),
      row(P, 'antiword add <word>',  '', 'Add to banned word list'),
      row(P, 'welcome on/off',       '', 'Welcome new members'),
      row(P, 'goodbye on/off',       '', 'Goodbye messages'),
      row(P, 'setwelcome <msg>',     '', 'Custom welcome text'),
      row(P, 'rules',                '', 'Show group rules'),
      row(P, 'setrules <rules>',     '', 'Set group rules'),
      row(P, 'kick @user',           '', 'Remove a member'),
      row(P, 'promote @user',        '', 'Make admin'),
      row(P, 'demote @user',         '', 'Remove admin'),
      row(P, 'mute / unmute',        '', 'Toggle group mute'),
      row(P, 'tagall [msg]', 'everyone · tag', 'Mention all members'),
      row(P, 'groupinfo',            '', 'Group statistics'),
      row(P, 'warn @user',           '', 'Issue a warning'),
      row(P, 'warnings @user',       '', 'Check warnings count'),
      row(P, 'resetwarn @user', 'clearwarn', 'Clear all warnings'),
      '', DS, `_← ${P}menu  ·  ${P}menu tools  ·  ${P}menu search  ·  ${P}menu owner_`,
    ].join('\n') }, { quoted: msg });
  }

  if (sub === 'owner') {
    return sock.sendMessage(jid, { text: [
      T, `${V}  👑  *O W N E R   C O M M A N D S*`, `${V}  ⚡ ${config.botName} v${config.botVersion}`, B, '',
      row(P, 'botstats',        'stats',         'Full runtime stats'),
      row(P, 'broadcast <msg>', 'bc',            'Send to all groups'),
      row(P, 'botowner',        '',              'Bot owner info'),
      row(P, 'setname <name>',  '',              'Change bot display name'),
      row(P, 'shutdown',        '',              'Power off the bot'),
      row(P, 'waprotect on/off','lock · unlock', 'WA Protection mode'),
      '', `  🔄 *〔 UPDATE & RELOAD 〕*`, SL,
      row(P, 'update',          '',              'Pull latest from GitHub'),
      row(P, 'update check',    '',              'Check if update available'),
      row(P, 'update status',   '',              'Show update engine status'),
      row(P, 'hotreload on/off','',              'Live reload cmds without restart'),
      row(P, 'autoupdate on/off','',             'Auto-pull updates on interval'),
      '', `  🤖 *〔 AUTO-FEATURES 〕*`, SL,
      row(P, 'autofeat',        'af',            'Full auto-features dashboard'),
      row(P, 'autobio on/off',  '',              'Rotate WhatsApp bio automatically'),
      row(P, 'autostatus on/off','',             'Post WA status automatically'),
      row(P, 'autopresence on/off','',           'Stay online during active hours'),
      row(P, 'autogreeting on/off','',           'Morning & evening greetings'),
      row(P, 'autoreact on/off','',              'React to every message'),
      row(P, 'autoaway on/off', '',              'Away message for DMs'),
      row(P, 'autoclean on/off','',              'Auto-clean database weekly'),
      row(P, 'autoread on/off', '',              'Auto mark messages as read'),
      row(P, 'autotyping on/off','',             'Show typing… before replies'),
      row(P, 'antispam on/off', '',              'Rate-limit spammy users'),
      row(P, 'autostatusview on/off','statusview','Auto-view contacts statuses'),
      '', `  🛡️ *〔 AUTO-PROTECT 〕*`, SL,
      row(P, 'autoprotect',     'ap',            'Full auto-protect dashboard'),
      row(P, 'antiraid on/off', '',              'Anti-Raid (mass-join detector)'),
      row(P, 'antiflood on/off','',              'Anti-Flood (burst messages)'),
      row(P, 'antidelete on/off','',             'Anti-Delete (recover deleted msgs)'),
      row(P, 'nightmode on/off','',              'Night Mode (auto mute by hours)'),
      row(P, 'memberveto on/off','veto',         'New member quarantine'),
      row(P, 'ghostmode on/off','ghost',         'Invisible mode (no receipts)'),
      row(P, 'antifake on/off', '',              'Remove fake WA numbers'),
      row(P, 'autowarnkick on/off','autowarn',   'Auto-kick at max warnings'),
      '', `  🔗 *〔 PAIRING 〕*`, SL,
      row(P, 'pair <phone>',    'paircode',      'Pair a number from WhatsApp'),
      row(P, 'pair status',     '',              'Show pairing server status'),
      row(P, 'pair help',       '',              'Show pairing help'),
      '', DS, `_← ${P}menu  ·  ${P}menu group_`,
    ].join('\n') }, { quoted: msg });
  }

  // ── Auto-Protect submenu ───────────────────────────────────────────────────
  if (sub === 'protect' || sub === 'autoprotect' || sub === 'ap') {
    const ap = require('../../utils/autoprotect');
    return sock.sendMessage(jid, { text: ap.statusText(P) }, { quoted: msg });
  }

  // ── Auto-Features submenu ─────────────────────────────────────────────────
  if (sub === 'autofeatures' || sub === 'af' || sub === 'autofeat') {
    const af = require('../../utils/autofeatures');
    return sock.sendMessage(jid, { text: af.statusText(P) }, { quoted: msg });
  }

  if (sub === 'search' || sub === 'find') {
    return sock.sendMessage(jid, { text: [
      T, `${V}  🔍  *S E A R C H   C O M M A N D S*`, `${V}  ⚡ ${config.botName} v${config.botVersion}`, B, '',
      row(P, 'ytsearch <query>',        'yt · yts · youtube', 'Search YouTube videos'),
      row(P, 'wiki <topic>',            'wikipedia · wp',     'Wikipedia summary'),
      row(P, 'lyrics <artist> - <song>','lyric',              'Song lyrics'),
      row(P, 'movie <title>',           'film · tv · series', 'Movie & TV info'),
      row(P, 'news [topic]',            '',                   'Latest news headlines'),
      row(P, 'gif <query>',             'giphy',              'Send a GIF'),
      '', DS, `_← ${P}menu  ·  ${P}menu tools  ·  ${P}menu dl_`,
    ].join('\n') }, { quoted: msg });
  }

  // ── Main Menu (image + caption) ───────────────────────────────────────────────
  const caption = [
    T,
    `${V}  ⚡ *N O V A S P A R K   M I N I*`,
    `${V}  v${config.botVersion} · 🌐 Multi-User Server · 2026`,
    TM,
    `${V}  ${greeting()}, *+${sender}*`,
    B, '',
    `> 🕐 ${now}`,
    `> ⚡ Uptime: *${upStr}*  ·  💾 ${memMB} MB`,
    `> 🤖 Nova AI  ·  📌 Prefix: *${P}*`,
    '', DS,
    sec('🤖', 'A I'),
    pill(P, 'ask / ai / chat / gpt  <question>'),
    pill(P, 'imagine / img  <prompt>'),
    pill(P, 'voice / tts  <text>'),
    pill(P, 'caption / desc  [send image]'),
    pill(P, 'tldr / summarize  <text>'),
    pill(P, 'roast  @user'),
    `     ↳ _Full AI menu: ${P}menu ai_`,
    sec('📥', 'D O W N L O A D S'),
    pill(P, 'tiktok / tt  <url>'),
    pill(P, 'song / play  <name or url>'),
    pill(P, 'video / ytmp4  <name or url>'),
    pill(P, 'ig / fb / pin  <url>'),
    `     ↳ _Or paste any link — auto-downloads!_`,
    sec('🔧', 'T O O L S'),
    pill(P, 'ping  ·  calc  ·  toss  ·  dice'),
    pill(P, 'time  ·  weather  ·  define  ·  tr  ·  qr'),
    pill(P, 'fact  ·  joke  ·  quote  ·  8ball'),
    pill(P, 'sticker  ·  toimage  ·  password'),
    pill(P, 'reverse  ·  fancy  ·  aesthetic'),
    sec('🔍', 'S E A R C H'),
    pill(P, 'ytsearch / yt  <query>'),
    pill(P, 'wiki  <topic>'),
    pill(P, 'lyrics  <artist> - <song>'),
    pill(P, 'movie / tv  <title>'),
    pill(P, 'news  [topic]  ·  gif  <query>'),
    sec('🛡️', 'G R O U P'),
    pill(P, 'antilink  ·  antiword  ·  welcome  ·  goodbye'),
    pill(P, 'kick  ·  promote  ·  demote  ·  mute'),
    pill(P, 'tagall  ·  groupinfo  ·  warn  ·  rules'),
    pill(P, 'setwelcome  ·  setrules  ·  resetwarn'),
    sec('👑', 'O W N E R'),
    pill(P, 'botstats  ·  broadcast  ·  shutdown'),
    pill(P, 'waprotect  ·  setname  ·  botowner'),
    pill(P, 'autofeat  ·  autoprotect  ·  update'),
    pill(P, 'pair <phone>  ·  pair status'),
    `     ↳ _Pair a new number directly from WhatsApp_`,
    '', DS, '',
    `📂 *${P}menu ai*  ·  *${P}menu dl*  ·  *${P}menu tools*`,
    `   *${P}menu search*  ·  *${P}menu group*  ·  *${P}menu owner*`,
    '',
    `_⚡ NovaSpark Mini v${config.botVersion} · Multi-User Server — by Dev-Ntando_`,
  ].join('\n');

  // ── Load menu image ──────────────────────────────────────────────────────────
  let imageSource = null;
  const assetsDir = path.resolve(__dirname, '../../assets');
  for (const fname of ['menu_image.jpg', 'menu_image.jpeg', 'menu_image.png']) {
    const fp = path.join(assetsDir, fname);
    if (fs.existsSync(fp)) { imageSource = { image: fs.readFileSync(fp) }; break; }
  }
  if (!imageSource) {
    const envUrl = process.env.MENU_IMAGE_URL || config.menuImageUrl;
    imageSource = envUrl
      ? { image: { url: envUrl } }
      : { image: { url: 'https://i.imgur.com/4M7IWwP.jpeg' } };
  }

  // ── Send image + caption quoted via vCard ─────────────────────────────────────
  try {
    await sock.sendMessage(jid, { ...imageSource, caption }, { quoted: fakeQuote });
  } catch {
    await sock.sendMessage(jid, { text: caption }, { quoted: msg });
  }
};

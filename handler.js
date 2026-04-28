/**
 * ⚡ NovaSpark Mini v2.0.0 — Message Handler
 * Routes commands, keyword replies, anti-spam, anti-link, auto-react.
 * By Dev-Ntando
 */
'use strict';

const config         = require('./config');
const antilinkMod    = require('./commands/group/antilink');
const antiwordMod    = require('./commands/group/antiword');
const waProtect      = require('./utils/waprotect');
const antiban        = require('./utils/antiban');
const { detectLink, extractUrl } = require('./utils/autoDownload');

// ── Lazy-load command registry ─────────────────────────────────────────────────
const COMMANDS = {
  // ── AI ──────────────────────────────────────────────────────────────────────
  ask:        () => require('./commands/free/ai'),
  ai:         () => require('./commands/free/ai'),
  chat:       () => require('./commands/free/ai'),
  gpt:        () => require('./commands/free/ai'),

  // ── Tools & Fun ─────────────────────────────────────────────────────────────
  menu:       () => require('./commands/free/menu'),
  help:       () => require('./commands/free/menu'),
  cmds:       () => require('./commands/free/menu'),
  fact:       () => require('./commands/free/fact'),
  joke:       () => require('./commands/free/joke'),
  quote:      () => require('./commands/free/quote'),
  ping:       () => require('./commands/free/ping'),
  qr:         () => require('./commands/free/qr'),
  calc:       () => require('./commands/free/calc'),
  toss:       () => require('./commands/free/toss'),
  '8ball':    () => require('./commands/free/eightball'),
  eightball:  () => require('./commands/free/eightball'),
  time:       () => require('./commands/free/time'),
  weather:    () => require('./commands/free/weather'),
  define:     () => require('./commands/free/define'),
  tr:         () => require('./commands/free/translate'),
  translate:  () => require('./commands/free/translate'),

  // ── Downloads ─────────────────────────────────────────────────────────────────
  tiktok:     () => require('./commands/downloads/tiktok'),
  tt:         () => require('./commands/downloads/tiktok'),
  ttdl:       () => require('./commands/downloads/tiktok'),
  song:       () => require('./commands/downloads/ytmp3'),
  play:       () => require('./commands/downloads/ytmp3'),
  ytmp3:      () => require('./commands/downloads/ytmp3'),
  video:      () => require('./commands/downloads/ytmp4'),
  ytmp4:      () => require('./commands/downloads/ytmp4'),
  ytvideo:    () => require('./commands/downloads/ytmp4'),
  ig:         () => require('./commands/downloads/instagram'),
  insta:      () => require('./commands/downloads/instagram'),
  igdl:       () => require('./commands/downloads/instagram'),
  reels:      () => require('./commands/downloads/instagram'),
  fb:         () => require('./commands/downloads/facebook'),
  fbdl:       () => require('./commands/downloads/facebook'),
  facebook:   () => require('./commands/downloads/facebook'),
  pin:        () => require('./commands/downloads/pinterest'),
  pindl:      () => require('./commands/downloads/pinterest'),
  pinterest:  () => require('./commands/downloads/pinterest'),

  // ── Group Management ─────────────────────────────────────────────────────────
  antilink:   () => require('./commands/group/antilink'),
  antiword:   () => require('./commands/group/antiword'),
  welcome:    () => require('./commands/group/welcome'),
  goodbye:    () => require('./commands/group/welcome'),
  kick:       () => require('./commands/group/kick'),
  mute:       () => require('./commands/group/mute'),
  unmute:     () => require('./commands/group/mute'),
  tagall:     () => require('./commands/group/tagall'),
  everyone:   () => require('./commands/group/tagall'),
  tag:        () => require('./commands/group/tagall'),
  groupinfo:  () => require('./commands/group/groupinfo'),
  promote:    () => require('./commands/group/promote'),
  demote:     () => require('./commands/group/demote'),
  setwelcome: () => require('./commands/group/setwelcome'),
  rules:      () => require('./commands/group/rules'),
  setrules:   () => require('./commands/group/rules'),
  warn:       () => require('./commands/group/warn'),
  warnings:   () => require('./commands/group/warn'),
  resetwarn:  () => require('./commands/group/warn'),
  clearwarn:  () => require('./commands/group/warn'),

  // ── Owner ─────────────────────────────────────────────────────────────────────
  botstats:   () => require('./commands/owner/botstats'),
  stats:      () => require('./commands/owner/botstats'),
  broadcast:  () => require('./commands/owner/broadcast'),
  bc:         () => require('./commands/owner/broadcast'),
  botowner:   () => require('./commands/owner/botowner'),
  shutdown:   () => require('./commands/owner/shutdown'),
  setname:    () => require('./commands/owner/setname'),
  // NOTE: WA Protection is admin-panel-only — no WhatsApp commands

  // ── Search ───────────────────────────────────────────────────────────────────
  ytsearch:   () => require('./commands/search/ytsearch'),
  yt:         () => require('./commands/search/ytsearch'),
  yts:        () => require('./commands/search/ytsearch'),
  youtube:    () => require('./commands/search/ytsearch'),
  wiki:       () => require('./commands/search/wiki'),
  wikipedia:  () => require('./commands/search/wiki'),
  wp:         () => require('./commands/search/wiki'),
  lyrics:     () => require('./commands/search/lyrics'),
  lyric:      () => require('./commands/search/lyrics'),
  movie:      () => require('./commands/search/movie'),
  film:       () => require('./commands/search/movie'),
  tv:         () => require('./commands/search/movie'),
  series:     () => require('./commands/search/movie'),
  news:       () => require('./commands/search/news'),
  gif:        () => require('./commands/search/gif'),
  giphy:      () => require('./commands/search/gif'),
};

// ── Anti-spam tracker ──────────────────────────────────────────────────────────
// Map<jid, Map<sender, { count, firstTs }>>
const spamTracker = new Map();

// ── Helpers ────────────────────────────────────────────────────────────────────
function getBody(msg) {
  return (
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption ||
    msg.message?.videoMessage?.caption || ''
  ).trim();
}

function getSender(msg) {
  return msg.key.participant || msg.key.remoteJid;
}

function isOwner(msg) {
  const sender = getSender(msg).split('@')[0].split(':')[0];
  const owners = Array.isArray(config.ownerNumber) ? config.ownerNumber : [config.ownerNumber];
  return owners.map(n => String(n).replace(/\D/g, '')).includes(String(sender).replace(/\D/g, ''));
}

async function isAdmin(sock, jid, participant) {
  try {
    const meta   = await sock.groupMetadata(jid);
    const admins = meta.participants.filter(p => p.admin).map(p => p.id);
    return admins.includes(participant);
  } catch { return false; }
}

async function isBotAdmin(sock, jid) {
  try {
    const botId = sock.user?.id?.split(':')[0] + '@s.whatsapp.net';
    return await isAdmin(sock, jid, botId);
  } catch { return false; }
}

// ── Anti-spam checker ──────────────────────────────────────────────────────────
async function checkAntiSpam(sock, msg) {
  if (!config.antiSpam) return false;
  const jid    = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return false;

  const sender = getSender(msg);
  if (await isAdmin(sock, jid, sender)) return false;
  if (isOwner(msg)) return false;

  const now    = Date.now();
  const window = config.antiSpamWindow * 1000;

  if (!spamTracker.has(jid)) spamTracker.set(jid, new Map());
  const groupMap = spamTracker.get(jid);

  let entry = groupMap.get(sender) || { count: 0, firstTs: now };
  if (now - entry.firstTs > window) entry = { count: 0, firstTs: now };
  entry.count++;
  groupMap.set(sender, entry);

  if (entry.count >= config.antiSpamLimit) {
    groupMap.delete(sender);
    try {
      const num = sender.split('@')[0];
      await sock.sendMessage(jid, {
        text: `⚠️ @${num} was *muted for spamming*. Slow down!`,
        mentions: [sender],
      });
      // Soft-mute: delete the spam message
      await sock.sendMessage(jid, { delete: msg.key }).catch(() => {});
    } catch {}
    return true;
  }
  return false;
}

// ── Main handler ───────────────────────────────────────────────────────────────
async function handler(sock, msg) {
  if (!msg.message) return;

  const jid    = msg.key.remoteJid;
  const body   = getBody(msg);
  const sender = getSender(msg);
  const prefix = config.prefix;

  // ── Auto-read (with jitter to avoid robot-scan fingerprint) ─────────────────
  if (config.autoRead) {
    try { await antiban.readWithJitter(sock, [msg.key]); } catch {}
  }

  // ── WA Protection Gate — ALL modes enforced here (admin-panel-only) ──────────
  {
    const isGroup  = jid?.endsWith('@g.us');
    const action   = waProtect.gate(jid, sender, isOwner(msg), isGroup);

    if (action === 'block' || action === 'silent') return; // drop silently

    if (action === 'lock') {
      try {
        await antiban.sendHuman(sock, jid, {
          text: '🛡️ *This bot is currently locked.*\nThe admin has enabled WA Protection.\nCommands and auto-replies are disabled for non-owner users.',
        }, { quoted: msg });
      } catch {}
      return;
    }

    if (action === 'grouponly') {
      try {
        await antiban.sendHuman(sock, jid, {
          text: '👥 *Group chats only.*\nThis bot only responds in group chats.\nPlease add it to a group to use it.',
        }, { quoted: msg });
      } catch {}
      return;
    }

    if (action === 'ratelimit') {
      try {
        await antiban.sendHuman(sock, jid, {
          text: '⏱️ *Slow down!*\nYou are sending messages too fast.\nPlease wait a moment before trying again.',
        }, { quoted: msg });
      } catch {}
      return;
    }
  }

  // ── Anti-link ────────────────────────────────────────────────────────────────
  if (jid?.endsWith('@g.us')) {
    try { await antilinkMod.enforce(sock, msg); } catch {}
    try { await antiwordMod.enforce(sock, msg); } catch {}
  }

  // ── Anti-spam ────────────────────────────────────────────────────────────────
  const spammed = await checkAntiSpam(sock, msg).catch(() => false);
  if (spammed) return;

  // ── Keyword auto-replies & Auto-Download (non-command messages) ──────────────
  if (!body.startsWith(prefix)) {
    const lower = body.toLowerCase();

    // ── Auto-Download: detect social media links and trigger downloader ──────
    const platform = detectLink(body);
    if (platform) {
      const url = extractUrl(body);
      if (url) {
        // Map platform to correct command loader
        const dlMap = {
          tiktok:    () => require('./commands/downloads/tiktok'),
          youtube:   () => require('./commands/downloads/ytmp4'),
          instagram: () => require('./commands/downloads/instagram'),
          facebook:  () => require('./commands/downloads/facebook'),
          pinterest: () => require('./commands/downloads/pinterest'),
        };
        const dlLoader = dlMap[platform];
        if (dlLoader) {
          if (config.autoReact) {
            try { await sock.sendMessage(jid, { react: { text: '📥', key: msg.key } }); } catch {}
          }
          try {
            const dlMod = dlLoader();
            await dlMod(sock, msg, [url], { isOwner: isOwner(msg) });
          } catch (e) {
            console.error(`[AutoDL] ${platform} error:`, e.message);
          }
          return;
        }
      }
    }

    // ── Keyword auto-replies ─────────────────────────────────────────────────
    for (const pair of config.autoReplyKeywords) {
      if (lower.includes(pair.keyword.toLowerCase())) {
        await antiban.sendHuman(sock, jid, { text: pair.reply }, { quoted: msg });
        return;
      }
    }
    return;
  }

  // ── Parse command ─────────────────────────────────────────────────────────────
  const [rawCmd, ...args] = body.slice(prefix.length).trim().split(/\s+/);
  const cmd = rawCmd.toLowerCase();

  const loader = COMMANDS[cmd];
  if (!loader) return; // unknown command — silently ignore

  // ── Auto-react to command ─────────────────────────────────────────────────────
  if (config.autoReact) {
    try {
      await sock.sendMessage(jid, { react: { text: '⚡', key: msg.key } });
    } catch {}
  }

  // ── antiban handles typing presence — skip manual composing here ─────────────

  // ── Load & execute ────────────────────────────────────────────────────────────
  try {
    const mod = loader();
    await mod(sock, msg, args, { isOwner: isOwner(msg), isAdmin: isAdmin.bind(null, sock, jid), isBotAdmin: isBotAdmin.bind(null, sock, jid), cmd, sendHuman: antiban.sendHuman.bind(antiban) });
  } catch (e) {
    console.error(`[Handler] Error in .${cmd}:`, e.message);
    await antiban.sendHuman(sock, jid, {
      text: `❌ *Error running* \`${prefix}${cmd}\`\n\n_${e.message}_`,
    }, { quoted: msg }).catch(() => {});
  } finally {
    if (config.autoTyping) {
      try { await sock.sendPresenceUpdate('paused', jid); } catch {}
    }
  }
}

module.exports = handler;

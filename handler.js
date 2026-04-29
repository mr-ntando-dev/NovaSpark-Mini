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
const autoProtect    = require('./utils/autoprotect');
const autoFeatures   = require('./utils/autofeatures');
const { detectLink, extractUrl } = require('./utils/autoDownload');

// ── Message cache for Anti-Delete (last 200 msgs per group) ───────────────────
const msgCache = new Map(); // Map<jid, Map<msgId, messageContent>>
const MSG_CACHE_LIMIT = 200;

function cacheMessage(jid, msgId, content) {
  if (!msgCache.has(jid)) msgCache.set(jid, new Map());
  const c = msgCache.get(jid);
  c.set(msgId, content);
  if (c.size > MSG_CACHE_LIMIT) {
    const oldest = c.keys().next().value;
    c.delete(oldest);
  }
}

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

  // ── AI Upgrades ───────────────────────────────────────────────────────────────
  imagine:     () => require('./commands/free/imagine'),
  img:         () => require('./commands/free/imagine'),
  generate:    () => require('./commands/free/imagine'),
  art:         () => require('./commands/free/imagine'),
  draw:        () => require('./commands/free/imagine'),

  voice:       () => require('./commands/free/tts'),
  tts:         () => require('./commands/free/tts'),
  speak:       () => require('./commands/free/tts'),
  say:         () => require('./commands/free/tts'),

  caption:     () => require('./commands/free/caption'),
  desc:        () => require('./commands/free/caption'),
  describe:    () => require('./commands/free/caption'),
  vision:      () => require('./commands/free/caption'),
  ocr:         () => require('./commands/free/caption'),

  summarize:   () => require('./commands/free/summarize'),
  tldr:        () => require('./commands/free/summarize'),
  sum:         () => require('./commands/free/summarize'),
  summary:     () => require('./commands/free/summarize'),
  shorten:     () => require('./commands/free/summarize'),

  roast:       () => require('./commands/free/roast'),
  burn:        () => require('./commands/free/roast'),

  // ── Tools: Sticker, Fancy Text, Password, Dice ────────────────────────────────
  sticker:     () => require('./commands/free/sticker'),
  s:           () => require('./commands/free/sticker'),
  toimage:     () => require('./commands/free/toimage'),
  toimg:       () => require('./commands/free/toimage'),
  password:    () => require('./commands/free/password'),
  pass:        () => require('./commands/free/password'),
  genpass:     () => require('./commands/free/password'),
  dice:        () => require('./commands/free/dice'),
  roll:        () => require('./commands/free/dice'),
  reverse:     () => require('./commands/free/reverse'),
  rev:         () => require('./commands/free/reverse'),
  flip:        () => require('./commands/free/reverse'),
  aesthetic:   () => require('./commands/free/aesthetic'),
  fancy:       () => require('./commands/free/aesthetic'),
  font:        () => require('./commands/free/aesthetic'),

  // ── Owner ─────────────────────────────────────────────────────────────────────
  botstats:    () => require('./commands/owner/botstats'),
  stats:       () => require('./commands/owner/botstats'),
  broadcast:   () => require('./commands/owner/broadcast'),
  bc:          () => require('./commands/owner/broadcast'),
  botowner:    () => require('./commands/owner/botowner'),
  shutdown:    () => require('./commands/owner/shutdown'),
  setname:     () => require('./commands/owner/setname'),

  // ── Pairing (owner-only) ─────────────────────────────────────────────────────
  pair:           () => require('./commands/owner/pair'),
  paircode:       () => require('./commands/owner/pair'),
  addbot:         () => require('./commands/owner/pair'),

  // ── Auto-Update & Hot-Reload (owner-only) ────────────────────────────────────
  update:         () => require('./commands/owner/update'),
  hotreload:      () => require('./commands/owner/update'),
  autoupdate:     () => require('./commands/owner/update'),
  restart:        () => require('./commands/owner/shutdown'),   // alias, shutdown handles restart too

  // ── Auto-Features (owner-only) ────────────────────────────────────────────────
  autofeat:       () => require('./commands/owner/autofeat'),
  autofeatures:   () => require('./commands/owner/autofeat'),
  af:             () => require('./commands/owner/autofeat'),
  autobio:        () => require('./commands/owner/autofeat'),
  autostatus:     () => require('./commands/owner/autofeat'),
  autopresence:   () => require('./commands/owner/autofeat'),
  autogreeting:   () => require('./commands/owner/autofeat'),
  autoreact:      () => require('./commands/owner/autofeat'),
  autoreactall:   () => require('./commands/owner/autofeat'),
  autoaway:       () => require('./commands/owner/autofeat'),
  autoclean:      () => require('./commands/owner/autofeat'),
  autocleandb:    () => require('./commands/owner/autofeat'),
  autoread:       () => require('./commands/owner/autofeat'),
  autotyping:     () => require('./commands/owner/autofeat'),
  autocompose:    () => require('./commands/owner/autofeat'),
  antispam:       () => require('./commands/owner/autofeat'),
  autostatusview: () => require('./commands/owner/autofeat'),
  statusview:     () => require('./commands/owner/autofeat'),

  // ── Auto-Protect (owner-only) ─────────────────────────────────────────────────
  autoprotect:    () => require('./commands/owner/autoprotect'),
  ap:             () => require('./commands/owner/autoprotect'),
  autostatus:     () => require('./commands/owner/autoprotect'),
  antiraid:       () => require('./commands/owner/autoprotect'),
  antiflood:      () => require('./commands/owner/autoprotect'),
  antidelete:     () => require('./commands/owner/autoprotect'),
  nightmode:      () => require('./commands/owner/autoprotect'),
  memberveto:     () => require('./commands/owner/autoprotect'),
  newmemberveto:  () => require('./commands/owner/autoprotect'),
  veto:           () => require('./commands/owner/autoprotect'),
  ghostmode:      () => require('./commands/owner/autoprotect'),
  ghost:          () => require('./commands/owner/autoprotect'),
  antifake:       () => require('./commands/owner/autoprotect'),
  antifakewa:     () => require('./commands/owner/autoprotect'),
  autowarnkick:   () => require('./commands/owner/autoprotect'),
  autowarn:       () => require('./commands/owner/autoprotect'),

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

  // ── Cache message for Anti-Delete ───────────────────────────────────────────
  if (jid?.endsWith('@g.us') && msg.key?.id) {
    const content = msg.message?.conversation
                 || msg.message?.extendedTextMessage?.text
                 || msg.message?.imageMessage?.caption
                 || msg.message?.videoMessage?.caption
                 || (msg.message?.imageMessage   ? '[image]'   : null)
                 || (msg.message?.videoMessage   ? '[video]'   : null)
                 || (msg.message?.stickerMessage ? '[sticker]' : null)
                 || (msg.message?.audioMessage   ? '[audio]'   : null)
                 || (msg.message?.documentMessage ? `[file: ${msg.message.documentMessage.fileName || 'document'}]` : null)
                 || null;
    if (content) cacheMessage(jid, msg.key.id, content);
  }

  // ── Auto-read (with jitter to avoid robot-scan fingerprint) ─────────────────
  // Ghost Mode overrides autoRead — suppress read receipts & presence entirely
  if (autoProtect.isGhostMode()) {
    // Do nothing — no read receipts, no online presence
  } else if (config.autoRead) {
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

  // ── Auto-Protect: Anti-Flood ─────────────────────────────────────────────────
  if (jid?.endsWith('@g.us') && !isOwner(msg)) {
    const flooded = await autoProtect.checkAntiFlood(sock, msg).catch(() => false);
    if (flooded) return;
  }

  // ── Auto-Protect: New Member Veto ────────────────────────────────────────────
  if (jid?.endsWith('@g.us') && !isOwner(msg)) {
    const vetoed = await autoProtect.checkVeto(sock, msg).catch(() => false);
    if (vetoed) return;
  }

  // ── Auto-Features: React All + Away message ───────────────────────────────
  await autoFeatures.handleAutoReactAll(sock, msg).catch(() => {});
  await autoFeatures.handleAutoAway(sock, msg).catch(() => {});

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

    // ── AI Auto-Commands (no prefix needed) ──────────────────────────────────
    // .imagine — "generate ...", "draw me ...", "create image ...", "make image ..."
    const imagineMatch = lower.match(/^(?:generate|draw me|create image|make image|create an image of|generate an image of|draw|paint me)\s+(.+)/i);
    if (imagineMatch) {
      if (config.autoReact) { try { await sock.sendMessage(jid, { react: { text: '🎨', key: msg.key } }); } catch {} }
      try { await require('./commands/free/imagine')(sock, msg, imagineMatch[1].trim().split(/\s+/), { isOwner: isOwner(msg) }); } catch (e) { console.error('[AutoAI:imagine]', e.message); }
      return;
    }

    // .caption — image sent with no caption (auto-describe)
    const hasImage = !!(msg.message?.imageMessage || msg.message?.viewOnceMessage?.message?.imageMessage);
    const imgCaption = msg.message?.imageMessage?.caption || '';
    if (hasImage && !imgCaption.trim()) {
      if (config.autoReact) { try { await sock.sendMessage(jid, { react: { text: '👁️', key: msg.key } }); } catch {} }
      try { await require('./commands/free/caption')(sock, msg, [], { isOwner: isOwner(msg) }); } catch (e) { console.error('[AutoAI:caption]', e.message); }
      return;
    }

    // .voice — "say ...", "speak ...", "read this ..."
    const voiceMatch = lower.match(/^(?:say|speak|read this|read aloud|read out)\s+(.+)/i)
      || (lower === 'read this' ? ['', ''] : null);
    if (voiceMatch && voiceMatch[1]?.trim()) {
      if (config.autoReact) { try { await sock.sendMessage(jid, { react: { text: '🎙️', key: msg.key } }); } catch {} }
      try { await require('./commands/free/tts')(sock, msg, voiceMatch[1].trim().split(/\s+/), { isOwner: isOwner(msg) }); } catch (e) { console.error('[AutoAI:voice]', e.message); }
      return;
    }

    // .tldr — "summarize this", "tldr this", "summarize:", "tldr:"
    const tldrMatch = lower.match(/^(?:summarize(?:\s+this)?|tldr(?:\s+this)?|sum this up)[:\s]*(.*)$/i);
    if (tldrMatch) {
      const tldrText = tldrMatch[1].trim();
      if (config.autoReact) { try { await sock.sendMessage(jid, { react: { text: '📝', key: msg.key } }); } catch {} }
      try { await require('./commands/free/summarize')(sock, msg, tldrText ? tldrText.split(/\s+/) : [], { isOwner: isOwner(msg) }); } catch (e) { console.error('[AutoAI:tldr]', e.message); }
      return;
    }

    // .roast — "roast @user", "roast me"
    const roastMatch = lower.match(/^roast\s+(.+)/i) || (lower.trim() === 'roast me' ? ['', 'me'] : null);
    if (roastMatch) {
      if (config.autoReact) { try { await sock.sendMessage(jid, { react: { text: '🔥', key: msg.key } }); } catch {} }
      const roastArgs = roastMatch[1]?.trim() === 'me' ? [] : (roastMatch[1] || '').trim().split(/\s+/);
      // For "roast me" — point back at the sender
      if (roastMatch[1]?.trim() === 'me') {
        const senderNum = getSender(msg).split('@')[0].split(':')[0];
        try { await require('./commands/free/roast')(sock, msg, ['@' + senderNum], { isOwner: isOwner(msg) }); } catch (e) { console.error('[AutoAI:roast]', e.message); }
      } else {
        try { await require('./commands/free/roast')(sock, msg, roastArgs, { isOwner: isOwner(msg) }); } catch (e) { console.error('[AutoAI:roast]', e.message); }
      }
      return;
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
    // Mark JID as responded (used by auto-away to reset timer)
    autoFeatures.markResponded(jid);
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

// ── Group-event handler (call from index.js on 'group-participants.update') ───
async function groupEventHandler(sock, update) {
  const { id: groupJid, participants, action } = update;

  if (action === 'add') {
    let groupMeta;
    try { groupMeta = await sock.groupMetadata(groupJid); } catch {}

    for (const participant of participants) {
      // Anti-Fake-WA: check and kick fake numbers on join
      if (groupMeta) {
        await autoProtect.checkAndKickFake(sock, groupJid, participant, groupMeta).catch(() => {});
      }

      // New Member Veto: register quarantine
      autoProtect.vetoMember(participant, groupJid);
    }

    // Anti-Raid: check if the batch join is suspicious
    if (groupMeta) {
      await autoProtect.checkAntiRaid(sock, groupJid, participants, groupMeta).catch(() => {});
    }
  }
}

// ── Deleted-message handler (call from index.js on message delete notif) ──────
async function deletedMessageHandler(sock, deletedKey) {
  const jid = deletedKey.remoteJid;
  if (!jid?.endsWith('@g.us')) return;

  const cached = msgCache.get(jid)?.get(deletedKey.id);
  if (!cached) return;

  let groupMeta;
  try { groupMeta = await sock.groupMetadata(jid); } catch {}

  await autoProtect.handleAntiDelete(sock, deletedKey, { conversation: cached }, groupMeta).catch(() => {});
}

module.exports = handler;
module.exports.groupEventHandler     = groupEventHandler;
module.exports.deletedMessageHandler = deletedMessageHandler;
module.exports.startAutoProtectTickers = (sock) => {
  // Auto-Protect night mode ticker
  autoProtect.startNightModeTicker(sock);

  // Auto-Features tickers (bio rotation, status posting, presence, greetings, etc.)
  const ownerNum = [].concat(config.ownerNumber)[0];
  const ownerJid = ownerNum ? String(ownerNum).replace(/\D/g, '') + '@s.whatsapp.net' : null;
  autoFeatures.startAll(sock, ownerJid);

  // Auto-Update & Hot-Reload engine
  const updater = require('./utils/autoupdate');
  updater.init(sock, ownerJid);
};

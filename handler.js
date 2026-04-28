/**
 * ⚡ NovaSpark Mini — Message Handler
 * Routes commands, keyword replies, and enforces group features.
 * By Dev-Ntando
 */
'use strict';

const config       = require('./config');
const antilinkMod  = require('./commands/group/antilink');

// ── Lazy-load commands ────────────────────────────────────────────────────────
const COMMANDS = {
  // Free
  menu:      () => require('./commands/free/menu'),
  help:      () => require('./commands/free/menu'),
  ask:       () => require('./commands/free/ai'),
  ai:        () => require('./commands/free/ai'),
  chat:      () => require('./commands/free/ai'),
  fact:      () => require('./commands/free/fact'),
  joke:      () => require('./commands/free/joke'),
  quote:     () => require('./commands/free/quote'),
  ping:      () => require('./commands/free/ping'),
  qr:        () => require('./commands/free/qr'),

  // Group
  antilink:  () => require('./commands/group/antilink'),
  welcome:   () => require('./commands/group/welcome'),
  kick:      () => require('./commands/group/kick'),
  mute:      () => require('./commands/group/mute'),
  unmute:    () => require('./commands/group/mute'),
  tagall:    () => require('./commands/group/tagall'),
  everyone:  () => require('./commands/group/tagall'),
  groupinfo: () => require('./commands/group/groupinfo'),

  // Owner
  botstats:  () => require('./commands/owner/botstats'),
  broadcast: () => require('./commands/owner/broadcast'),
};

// ── Helpers ───────────────────────────────────────────────────────────────────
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

// ── Main handler ──────────────────────────────────────────────────────────────
async function handler(sock, msg) {
  if (!msg.message) return;

  const jid    = msg.key.remoteJid;
  const body   = getBody(msg);
  const sender = getSender(msg);
  const prefix = config.prefix;

  // ── Auto-read ──────────────────────────────────────────────────────────────
  if (config.autoRead) {
    try { await sock.readMessages([msg.key]); } catch {}
  }

  // ── Anti-link enforcement ──────────────────────────────────────────────────
  if (jid?.endsWith('@g.us')) {
    try { await antilinkMod.enforce(sock, msg); } catch {}
  }

  // ── Keyword auto-replies (non-command messages) ───────────────────────────
  if (!body.startsWith(prefix)) {
    const lower = body.toLowerCase();
    for (const pair of config.autoReplyKeywords) {
      if (lower.includes(pair.keyword.toLowerCase())) {
        await sock.sendMessage(jid, { text: pair.reply });
        return;
      }
    }
    return;
  }

  // ── Parse command ─────────────────────────────────────────────────────────
  const [rawCmd, ...args] = body.slice(prefix.length).trim().split(/\s+/);
  const cmd               = rawCmd.toLowerCase();

  if (!COMMANDS[cmd]) return; // unknown command — ignore

  // ── Permission checks ──────────────────────────────────────────────────────
  const ownerOnly  = ['botstats', 'broadcast'];
  const adminOnly  = ['kick', 'mute', 'unmute', 'tagall', 'everyone', 'groupinfo', 'antilink', 'welcome'];

  if (ownerOnly.includes(cmd) && !isOwner(msg)) {
    await sock.sendMessage(jid, { text: '🔒 This command is for the bot owner only.' });
    return;
  }

  if (adminOnly.includes(cmd) && jid?.endsWith('@g.us')) {
    const admin = await isAdmin(sock, jid, sender);
    if (!admin && !isOwner(msg)) {
      await sock.sendMessage(jid, { text: '🔒 This command is for group admins only.' });
      return;
    }
  }

  // ── Execute ───────────────────────────────────────────────────────────────
  try {
    if (config.autoTyping) {
      try { await sock.sendPresenceUpdate('composing', jid); } catch {}
    }

    // Special: `.unmute` passes isMute = false
    if (cmd === 'unmute') {
      await COMMANDS[cmd]()(sock, msg, args, false);
    } else {
      await COMMANDS[cmd]()(sock, msg, args);
    }
  } catch (e) {
    console.error(`[Handler] Error executing .${cmd}:`, e.message);
    try {
      await sock.sendMessage(jid, { text: `⚠️ Command failed: ${e.message}` });
    } catch {}
  }
}

module.exports = handler;

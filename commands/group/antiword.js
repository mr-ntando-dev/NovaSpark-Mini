/**
 * ⚡ NovaSpark Mini — Anti-Word / Bad Word Filter
 * Auto-enforced on every group message. Admins are exempt.
 * .antiword on|off           — toggle filter
 * .antiword add <word>       — add a banned word
 * .antiword remove <word>    — remove a banned word
 * .antiword list             — show current banned words
 * By Dev-Ntando
 */
'use strict';

const { getGroup, setGroup } = require('../../database');
const config = require('../../config');

/**
 * Called automatically by handler.js on every group message.
 * Deletes the message and warns the user if a banned word is found.
 */
async function enforce(sock, msg) {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return;

  const gs = getGroup(jid);
  if (!gs.antiword) return;

  const badwords = Array.isArray(gs.badwords) ? gs.badwords : [];
  if (badwords.length === 0) return;

  const body = (
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption ||
    msg.message?.videoMessage?.caption || ''
  ).toLowerCase().trim();

  if (!body) return;

  const found = badwords.find(w => body.includes(w.toLowerCase()));
  if (!found) return;

  const sender = msg.key.participant || msg.key.remoteJid;

  // Admins are exempt
  try {
    const meta   = await sock.groupMetadata(jid);
    const admins = meta.participants.filter(p => p.admin).map(p => p.id);
    if (admins.includes(sender)) return;
  } catch {}

  // Delete the offending message
  try { await sock.sendMessage(jid, { delete: msg.key }); } catch {}

  // Warn the user
  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🚫  A N T I - W O R D          ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `⚠️ @${sender.split('@')[0]} — *Banned word detected!*`,
      `Your message has been removed.`,
      ``,
      `_Repeated violations may result in removal from the group._`,
    ].join('\n'),
    mentions: [sender],
  }).catch(() => {});
}

/** .antiword command handler */
module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;

  if (!jid?.endsWith('@g.us')) {
    return sock.sendMessage(jid, {
      text: `⚠️ *Groups only.* This command only works in group chats.`,
    }, { quoted: msg });
  }

  const sender  = msg.key.participant || msg.key.remoteJid;
  const adminOk = await ctx.isAdmin(sender);
  if (!adminOk && !ctx.isOwner) {
    return sock.sendMessage(jid, {
      text: `❌ *Admins only.* You need to be a group admin to manage the word filter.`,
    }, { quoted: msg });
  }

  const sub  = (args[0] || '').toLowerCase();
  const word = args.slice(1).join(' ').toLowerCase().trim();
  const gs   = getGroup(jid);
  const bw   = Array.isArray(gs.badwords) ? [...gs.badwords] : [];

  // ── .antiword on / off ────────────────────────────────────────────────────
  if (sub === 'on' || sub === 'off') {
    const enable = sub === 'on';
    setGroup(jid, { antiword: enable });
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🚫  A N T I - W O R D          ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `${enable ? '✅' : '🔴'} Anti-Word filter is now *${sub.toUpperCase()}*`,
        ``,
        bw.length > 0
          ? `📋 *Banned words (${bw.length}):* ${bw.join(', ')}`
          : `📋 *No banned words set yet.* Use \`${config.prefix}antiword add <word>\``,
        ``,
        `_${enable ? 'Messages containing banned words will be deleted.' : 'Word filter is disabled.'}_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── .antiword add <word> ──────────────────────────────────────────────────
  if (sub === 'add') {
    if (!word) {
      return sock.sendMessage(jid, {
        text: `❌ *Specify a word.* Example: \`${config.prefix}antiword add badword\``,
      }, { quoted: msg });
    }
    if (bw.includes(word)) {
      return sock.sendMessage(jid, {
        text: `ℹ️ *"${word}"* is already in the banned words list.`,
      }, { quoted: msg });
    }
    bw.push(word);
    setGroup(jid, { badwords: bw });
    return sock.sendMessage(jid, {
      text: [
        `✅ *Added to banned words:* \`${word}\``,
        ``,
        `📋 *Banned words (${bw.length}):* ${bw.join(', ')}`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── .antiword remove <word> ───────────────────────────────────────────────
  if (sub === 'remove' || sub === 'del' || sub === 'delete') {
    if (!word) {
      return sock.sendMessage(jid, {
        text: `❌ *Specify a word.* Example: \`${config.prefix}antiword remove badword\``,
      }, { quoted: msg });
    }
    const idx = bw.indexOf(word);
    if (idx === -1) {
      return sock.sendMessage(jid, {
        text: `ℹ️ *"${word}"* is not in the banned words list.`,
      }, { quoted: msg });
    }
    bw.splice(idx, 1);
    setGroup(jid, { badwords: bw });
    return sock.sendMessage(jid, {
      text: [
        `✅ *Removed from banned words:* \`${word}\``,
        ``,
        bw.length > 0
          ? `📋 *Remaining (${bw.length}):* ${bw.join(', ')}`
          : `📋 *No banned words left.*`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── .antiword list ────────────────────────────────────────────────────────
  if (sub === 'list' || sub === 'show') {
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🚫  A N T I - W O R D          ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `🔧 *Filter:* ${gs.antiword ? '✅ ON' : '🔴 OFF'}`,
        ``,
        bw.length > 0
          ? `📋 *Banned words (${bw.length}):*\n${bw.map((w, i) => `  ${i + 1}. ${w}`).join('\n')}`
          : `📋 *No banned words set yet.*`,
        ``,
        `_Use \`${config.prefix}antiword add <word>\` to add._`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── Usage (no valid subcommand) ───────────────────────────────────────────
  return sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🚫  A N T I - W O R D          ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `📌 *Usage:*`,
      `  ╰┈➤ \`${config.prefix}antiword on\``,
      `  ╰┈➤ \`${config.prefix}antiword off\``,
      `  ╰┈➤ \`${config.prefix}antiword add <word>\``,
      `  ╰┈➤ \`${config.prefix}antiword remove <word>\``,
      `  ╰┈➤ \`${config.prefix}antiword list\``,
      ``,
      `_Admins are always exempt from the filter._`,
    ].join('\n'),
  }, { quoted: msg });
};

module.exports.enforce = enforce;

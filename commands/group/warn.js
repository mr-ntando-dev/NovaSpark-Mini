/**
 * ⚡ NovaSpark Mini v2.0.0 — Warn System
 * .warn @user [reason]   — issue warning
 * .warnings @user        — check warnings
 * .resetwarn @user       — clear warnings
 * .clearwarn @user       — alias for resetwarn
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');
const db     = require('../../database');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

function getCmd(msg) {
  const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
  return text.trim().split(/\s+/)[0].replace(config.prefix, '').toLowerCase();
}

module.exports = async (sock, msg, args, ctx) => {
  const jid     = msg.key.remoteJid;
  const cmdName = getCmd(msg);

  if (!jid?.endsWith('@g.us'))
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.*` }, { quoted: msg });

  const sender  = msg.key.participant || msg.key.remoteJid;
  const adminOk = await ctx.isAdmin(sender);

  const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  const target    = mentioned[0];

  // ── .warnings ─────────────────────────────────────────────────────────────
  if (cmdName === 'warnings') {
    if (!target)
      return sock.sendMessage(jid, {
        text: `❓ *Usage:* \`${config.prefix}warnings @user\``,
      }, { quoted: msg });

    const count  = db.getWarnCount(jid, target);
    const max    = config.maxWarnings || 3;
    const num    = target.split('@')[0];
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  ⚠️  W A R N I N G S`, FTR, '',
        `👤 *User:* @${num}`,
        `⚠️ *Warnings:* ${count} / ${max}`,
        count >= max ? `\n🔴 _Max warnings reached!_` : '',
      ].filter(v => v !== '').join('\n'),
      mentions: [target],
    }, { quoted: msg });
  }

  // ── .resetwarn / .clearwarn ──────────────────────────────────────────────
  if (cmdName === 'resetwarn' || cmdName === 'clearwarn') {
    if (!adminOk && !ctx.isOwner)
      return sock.sendMessage(jid, { text: `❌ *Admins only.*` }, { quoted: msg });
    if (!target)
      return sock.sendMessage(jid, {
        text: `❓ *Usage:* \`${config.prefix}resetwarn @user\``,
      }, { quoted: msg });

    db.resetWarns(jid, target);
    return sock.sendMessage(jid, {
      text: [HDR, `║  ✅  W A R N S   C L E A R E D`, FTR, '', `Warnings for @${target.split('@')[0]} have been reset.`].join('\n'),
      mentions: [target],
    }, { quoted: msg });
  }

  // ── .warn ─────────────────────────────────────────────────────────────────
  if (!adminOk && !ctx.isOwner)
    return sock.sendMessage(jid, { text: `❌ *Admins only.*` }, { quoted: msg });

  if (!target)
    return sock.sendMessage(jid, {
      text: `❓ *Usage:* \`${config.prefix}warn @user [reason]\``,
    }, { quoted: msg });

  const reason = args.filter(a => !a.includes('@')).join(' ').trim() || 'No reason given';
  const count  = db.addWarn(jid, target);
  const max    = config.maxWarnings || 3;
  const num    = target.split('@')[0];

  const lines = [
    HDR, `║  ⚠️  W A R N I N G   I S S U E D`, FTR, '',
    `👤 *User:* @${num}`,
    `📝 *Reason:* ${reason}`,
    `⚠️ *Warnings:* ${count} / ${max}`,
    '', SEP, `_⚡ ${config.botName} · Group Management_`,
  ];

  if (count >= max) {
    lines.splice(-1, 0, `🔴 *Max warnings reached! Consider kicking this user.*`);
  }

  await sock.sendMessage(jid, { text: lines.join('\n'), mentions: [target] }, { quoted: msg });
};

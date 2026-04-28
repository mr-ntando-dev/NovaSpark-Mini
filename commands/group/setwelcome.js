/**
 * ⚡ NovaSpark Mini v2.0.0 — Set Welcome Message
 * .setwelcome <message>
 * Placeholders: {name} {group} {count}
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');
const db     = require('../../database');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us'))
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.*` }, { quoted: msg });

  const sender  = msg.key.participant || msg.key.remoteJid;
  const adminOk = await ctx.isAdmin(sender);
  if (!adminOk && !ctx.isOwner)
    return sock.sendMessage(jid, { text: `❌ *Admins only.*` }, { quoted: msg });

  const text = args.join(' ').trim();

  if (!text) {
    const current = db.getGroupSetting(jid, 'welcomeMsg') || '_Default welcome message_';
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  👋  S E T   W E L C O M E`, FTR, '',
        `❓ *Usage:* \`${config.prefix}setwelcome <message>\``,
        '',
        `📋 *Placeholders:*`,
        `  {name}  — new member's name`,
        `  {group} — group name`,
        `  {count} — member count`,
        '',
        `📌 *Current:* ${current}`,
      ].join('\n'),
    }, { quoted: msg });
  }

  db.setGroupSetting(jid, 'welcomeMsg', text);

  await sock.sendMessage(jid, {
    text: [
      HDR, `║  👋  S E T   W E L C O M E`, FTR, '',
      `✅ *Welcome message updated!*`, '',
      `📝 _${text}_`,
    ].join('\n'),
  }, { quoted: msg });
};

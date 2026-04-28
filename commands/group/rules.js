/**
 * ⚡ NovaSpark Mini v2.0.0 — Group Rules
 * .rules          — show rules
 * .setrules <...> — set rules (admin only)
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');
const db     = require('../../database');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

module.exports = async (sock, msg, args, ctx) => {
  const jid     = msg.key.remoteJid;
  const cmdName = (msg.message?.conversation || msg.message?.extendedTextMessage?.text || '')
    .trim().split(/\s+/)[0].replace(config.prefix, '').toLowerCase();

  if (!jid?.endsWith('@g.us'))
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.*` }, { quoted: msg });

  // .setrules
  if (cmdName === 'setrules') {
    const sender  = msg.key.participant || msg.key.remoteJid;
    const adminOk = await ctx.isAdmin(sender);
    if (!adminOk && !ctx.isOwner)
      return sock.sendMessage(jid, { text: `❌ *Admins only.*` }, { quoted: msg });

    const text = args.join(' ').trim();
    if (!text)
      return sock.sendMessage(jid, {
        text: `❓ *Usage:* \`${config.prefix}setrules <rules text>\``,
      }, { quoted: msg });

    db.setGroupSetting(jid, 'rules', text);
    return sock.sendMessage(jid, {
      text: [HDR, `║  📋  G R O U P   R U L E S`, FTR, '', `✅ *Rules updated!*`].join('\n'),
    }, { quoted: msg });
  }

  // .rules
  const rules = db.getGroupSetting(jid, 'rules');
  if (!rules) {
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  📋  G R O U P   R U L E S`, FTR, '',
        `⚠️ *No rules set yet.*`,
        `Admins can set rules with \`${config.prefix}setrules <text>\``,
      ].join('\n'),
    }, { quoted: msg });
  }

  await sock.sendMessage(jid, {
    text: [
      HDR, `║  📋  G R O U P   R U L E S`, FTR, '',
      rules,
      '', SEP,
      `_⚡ ${config.botName} · Group Management_`,
    ].join('\n'),
  }, { quoted: msg });
};

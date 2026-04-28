/**
 * ⚡ NovaSpark Mini v2.0.0 — Set Bot Display Name
 * .setname <name>  (owner only)
 * Changes the WhatsApp display name of the bot account.
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;

  if (!ctx.isOwner)
    return sock.sendMessage(jid, { text: `❌ *Owner only command.*` }, { quoted: msg });

  const name = args.join(' ').trim();
  if (!name)
    return sock.sendMessage(jid, {
      text: `❓ *Usage:* \`${config.prefix}setname <new name>\``,
    }, { quoted: msg });

  try {
    await sock.updateProfileName(name);
    await sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  ✏️  S E T   N A M E`,
        `╚══════════════════════════════════╝`, '',
        `✅ *Display name updated!*`,
        `📝 _${name}_`,
      ].join('\n'),
    }, { quoted: msg });
  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *Failed to update name.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

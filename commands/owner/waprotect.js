/**
 * ⚡ NovaSpark Mini — WA Protection Command
 * Owner-only command to enable/disable WA protection via WhatsApp.
 *
 * Usage:
 *   .waprotect         → toggle on/off
 *   .waprotect on      → enable
 *   .waprotect off     → disable
 *   .lock              → enable
 *   .unlock            → disable
 *   .wap               → toggle
 *
 * By Dev-Ntando
 */
'use strict';

const waProtect = require('../../utils/waprotect');

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;

  // Owner-only guard
  if (!ctx.isOwner) {
    return sock.sendMessage(jid, { text: '❌ *Owner only command.*' }, { quoted: msg });
  }

  // Determine the raw command alias used (.lock / .unlock / .waprotect / .wap)
  const body = (
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text || ''
  ).trim().toLowerCase();
  const alias = body.split(/\s+/)[0].replace(/^\./, '');

  // Decide desired state
  let enable;
  if (alias === 'lock' || args[0] === 'on' || args[0] === 'enable') {
    enable = true;
  } else if (alias === 'unlock' || args[0] === 'off' || args[0] === 'disable') {
    enable = false;
  } else {
    // toggle
    enable = !waProtect.isActive();
  }

  if (enable) {
    waProtect.enable();
    await sock.sendMessage(jid, {
      text:
        '🔒 *WA Protection ENABLED*\n\n' +
        'All non-owner users are now blocked from using the bot.\n' +
        'Only the bot owner can interact.\n\n' +
        'Use *.waprotect off* or *.unlock* to disable.',
    }, { quoted: msg });
  } else {
    waProtect.disable();
    await sock.sendMessage(jid, {
      text:
        '🔓 *WA Protection DISABLED*\n\n' +
        'The bot is now open to all users.\n\n' +
        'Use *.waprotect on* or *.lock* to enable protection again.',
    }, { quoted: msg });
  }
};

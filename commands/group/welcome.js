/**
 * ⚡ NovaSpark Mini v2.0.0 — Welcome / Goodbye
 * .welcome on/off — toggle welcome messages
 * .goodbye on/off — toggle goodbye messages
 * By Dev-Ntando
 */
'use strict';
const { getGroup, setGroup } = require('../../database');
const config = require('../../config');

/** .welcome on/off */
async function handleWelcome(sock, msg, args, ctx) {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) {
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.*` }, { quoted: msg });
  }

  const sender  = msg.key.participant || msg.key.remoteJid;
  const adminOk = await ctx.isAdmin(sender);
  if (!adminOk && !ctx.isOwner) {
    return sock.sendMessage(jid, { text: `❌ *Admins only.*` }, { quoted: msg });
  }

  const toggle = args[0]?.toLowerCase();
  if (!['on', 'off'].includes(toggle)) {
    const gs = getGroup(jid);
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  👋  W E L C O M E              ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `📊 *Status:* ${gs.welcome ? '✅ ON' : '🔴 OFF'}`,
        ``,
        `❓ *Usage:*`,
        `  ╰┈➤ \`${config.prefix}welcome on/off\``,
        `  ╰┈➤ \`${config.prefix}setwelcome <custom message>\``,
        ``,
        `_Use {name} for member name, {group} for group name, {count} for member count._`,
      ].join('\n'),
    }, { quoted: msg });
  }

  setGroup(jid, { welcome: toggle === 'on' });

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  👋  W E L C O M E              ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `${toggle === 'on' ? '✅' : '🔴'} Welcome Messages are now *${toggle.toUpperCase()}*`,
    ].join('\n'),
  }, { quoted: msg });
}

/** .goodbye on/off */
async function handleGoodbye(sock, msg, args, ctx) {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) {
    return sock.sendMessage(jid, { text: `⚠️ *Groups only.*` }, { quoted: msg });
  }

  const sender  = msg.key.participant || msg.key.remoteJid;
  const adminOk = await ctx.isAdmin(sender);
  if (!adminOk && !ctx.isOwner) {
    return sock.sendMessage(jid, { text: `❌ *Admins only.*` }, { quoted: msg });
  }

  const toggle = args[0]?.toLowerCase();
  if (!['on', 'off'].includes(toggle)) {
    const gs = getGroup(jid);
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  👋  G O O D B Y E             ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `📊 *Status:* ${gs.goodbye ? '✅ ON' : '🔴 OFF'}`,
        ``,
        `❓ *Usage:* \`${config.prefix}goodbye on/off\``,
      ].join('\n'),
    }, { quoted: msg });
  }

  setGroup(jid, { goodbye: toggle === 'on' });

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  👋  G O O D B Y E             ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `${toggle === 'on' ? '✅' : '🔴'} Goodbye Messages are now *${toggle.toUpperCase()}*`,
    ].join('\n'),
  }, { quoted: msg });
}

module.exports = async (sock, msg, args, ctx) => {
  if (ctx.cmd === 'goodbye') return handleGoodbye(sock, msg, args, ctx);
  return handleWelcome(sock, msg, args, ctx);
};

/** Called when a new member joins */
module.exports.onJoin = async (sock, groupJid, newParticipants) => {
  const gs = getGroup(groupJid);
  if (!gs.welcome) return;

  try {
    const meta  = await sock.groupMetadata(groupJid);
    const count = meta.participants.length;
    const customMsg = gs.welcomeMsg || null;

    for (const jid of newParticipants) {
      const num = jid.split('@')[0];
      let txt;
      if (customMsg) {
        txt = customMsg
          .replace(/{name}/gi, `@${num}`)
          .replace(/{group}/gi, meta.subject)
          .replace(/{count}/gi, count);
      } else {
        txt = [
          `╔══════════════════════════════════╗`,
          `║  🎉  W E L C O M E !            ║`,
          `╚══════════════════════════════════╝`,
          ``,
          `👋 Welcome to *${meta.subject}*, @${num}! 🎊`,
          ``,
          `You are member *#${count}* — glad to have you here!`,
          `Type *${config.prefix}menu* to see what the bot can do. ⚡`,
          ``,
          `_Please read the group rules and respect everyone._`,
        ].join('\n');
      }
      await sock.sendMessage(groupJid, { text: txt, mentions: [jid] });
    }
  } catch {}
};

/** Called when a member leaves */
module.exports.onLeave = async (sock, groupJid, leftParticipants) => {
  const gs = getGroup(groupJid);
  if (!gs.goodbye) return;

  try {
    const meta = await sock.groupMetadata(groupJid).catch(() => null);
    for (const jid of leftParticipants) {
      const num = jid.split('@')[0];
      await sock.sendMessage(groupJid, {
        text: [
          `╔══════════════════════════════════╗`,
          `║  👋  G O O D B Y E             ║`,
          `╚══════════════════════════════════╝`,
          ``,
          `😔 @${num} has left *${meta?.subject || 'the group'}*.`,
          `We will miss you! Take care. 🙏`,
        ].join('\n'),
        mentions: [jid],
      });
    }
  } catch {}
};

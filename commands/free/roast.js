/**
 * ⚡ NovaSpark Mini — .roast
 * AI roasts a tagged person (fun/comedy)
 * By Dev-Ntando
 */
'use strict';

const { chatAI } = require('../../utils/api');
const config     = require('../../config');

const TOP  = '╔══〔 🔥 〕══════════════════════╗';
const BOT  = '╚══〔 ⚡ 〕══════════════════════╝';
const THIN = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';
const SEP  = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

module.exports = async function roast(sock, msg, args) {
  const jid     = msg.key.remoteJid;
  const P       = config.prefix;

  // Get the target — quoted message sender, @mention, or args name
  let targetName = null;
  let targetMention = null;

  // Check for @mention
  const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  if (mentioned.length > 0) {
    targetMention = mentioned[0];
    targetName    = '@' + targetMention.split('@')[0];
  }

  // Check for quoted message
  const quotedParticipant = msg.message?.extendedTextMessage?.contextInfo?.participant;
  if (!targetName && quotedParticipant) {
    targetMention = quotedParticipant;
    targetName    = '@' + quotedParticipant.split('@')[0];
  }

  // Fallback to text args
  if (!targetName && args.length > 0) {
    targetName = args.join(' ').trim();
  }

  if (!targetName) {
    return sock.sendMessage(jid, {
      text: [
        TOP,
        `║  🔥  *R O A S T*   ·   ${config.botName}`,
        BOT,
        ``,
        `❓ *How to use:*`,
        THIN,
        `  ╰┈➤ *${P}roast* @mention someone`,
        `  ╰┈➤ Quote someone's message + *${P}roast*`,
        `  ╰┈➤ *${P}roast* John (by name)`,
        ``,
        `🔥 _Nova will absolutely destroy them (lovingly)._`,
        `⚠️ _For fun only — no personal attacks._`,
        ``,
        THIN,
        `_⚡ Nova Roast Engine · ${config.botName} by Dev-Ntando_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try { await sock.sendMessage(jid, { react: { text: '🔥', key: msg.key } }); } catch {}

  try {
    const systemPrompt = `You are Nova, the savage roast master of NovaSpark Mini WhatsApp bot.
Write a hilarious, creative roast for the person. 
Rules:
- Keep it funny and witty, not genuinely mean or offensive
- No slurs, racism, or genuinely hurtful content
- Use emojis for dramatic effect
- 4-6 lines maximum
- End with a playful "but we love you though 💙" line
- Make it feel like friendly group chat banter`;

    const roastText = await chatAI(
      `Roast ${targetName} in a funny, creative way for a WhatsApp group chat.`,
      systemPrompt
    );

    const reply = [
      TOP,
      `║  🔥  *R O A S T*   ·   ${config.botName}`,
      BOT,
      ``,
      `🎯 *Target:* ${targetName}`,
      ``,
      SEP,
      ``,
      roastText,
      ``,
      THIN,
      `_⚡ Nova Roast Engine · ${config.botName} · For fun only!_ 😂`,
    ].join('\n');

    const sendOpts = targetMention
      ? { text: reply, mentions: [targetMention] }
      : { text: reply };

    await sock.sendMessage(jid, sendOpts, { quoted: msg });
    try { await sock.sendMessage(jid, { react: { text: '😂', key: msg.key } }); } catch {}

  } catch (e) {
    console.error('[roast]', e.message);
    try { await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }); } catch {}
    await sock.sendMessage(jid, {
      text: `❌ *Roast failed.*\n_${e.message}_\n\nTry again in a moment.`,
    }, { quoted: msg });
  }
};

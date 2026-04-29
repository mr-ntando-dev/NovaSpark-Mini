/**
 * ⚡ NovaSpark Mini — .summarize / .tldr / .sum
 * AI Text Summarizer — summarizes long text or quoted messages
 * By Dev-Ntando
 */
'use strict';

const { chatAI } = require('../../utils/api');
const config     = require('../../config');

const TOP  = '╔══〔 📝 〕══════════════════════╗';
const BOT  = '╚══〔 ⚡ 〕══════════════════════╝';
const THIN = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';
const SEP  = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';

module.exports = async function summarize(sock, msg, args) {
  const jid = msg.key.remoteJid;
  const P   = config.prefix;

  // Get text from args OR from quoted message
  const quotedText = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation
    || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text
    || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage?.caption
    || null;

  const text = args.join(' ').trim() || quotedText;

  if (!text || text.length < 30) {
    return sock.sendMessage(jid, {
      text: [
        TOP,
        `║  📝  *S U M M A R I Z E*   ·   ${config.botName}`,
        BOT,
        ``,
        `❓ *How to use:*`,
        THIN,
        `  ╰┈➤ *${P}tldr* _paste your long text here..._`,
        `  ╰┈➤ Quote any long message + reply with *${P}tldr*`,
        `  ╰┈➤ *${P}summarize* _a long article or paragraph_`,
        ``,
        `💡 _Nova will summarize into clean bullet points._`,
        `📏 _Needs at least 30 characters of text._`,
        ``,
        THIN,
        `_⚡ Nova AI · ${config.botName} by Dev-Ntando_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try { await sock.sendMessage(jid, { react: { text: '📝', key: msg.key } }); } catch {}
  await sock.sendMessage(jid, {
    text: `📝 _Nova is summarizing..._\n\n⏳ _Just a moment..._`,
  }, { quoted: msg });

  try {
    const systemPrompt = `You are Nova, a concise summarizer. 
Summarize the following text into clear, punchy bullet points.
Use this exact format:
• [key point]
• [key point]
• [key point]
End with a 1-sentence "TL;DR:" conclusion.
Be brief but complete. Maximum 6 bullet points.`;

    const summary = await chatAI(text, systemPrompt);

    const time = new Date().toLocaleTimeString('en-ZA', {
      timeZone: config.timezone || 'Africa/Harare',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });

    const wordCount = text.split(/\s+/).length;

    await sock.sendMessage(jid, {
      text: [
        TOP,
        `║  📝  *S U M M A R I Z E*   ·   ${config.botName}`,
        BOT,
        ``,
        `📊 *Original:* _${wordCount} words_`,
        ``,
        SEP,
        ``,
        summary,
        ``,
        THIN,
        `🕐 _${time}_   ·   _⚡ Nova AI · ${config.botName}_`,
      ].join('\n'),
    }, { quoted: msg });

    try { await sock.sendMessage(jid, { react: { text: '✅', key: msg.key } }); } catch {}

  } catch (e) {
    console.error('[summarize]', e.message);
    try { await sock.sendMessage(jid, { react: { text: '❌', key: msg.key } }); } catch {}
    await sock.sendMessage(jid, {
      text: `❌ *Summarization failed.*\n_${e.message}_\n\nTry again in a moment.`,
    }, { quoted: msg });
  }
};

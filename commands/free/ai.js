/**
 * ⚡ NovaSpark Mini v2.0.0 — AI Command (Modded WhatsApp Edition)
 * .ask / .ai / .chat / .gpt
 * Styled like a GB/WhatsApp Plus modded bot — heavy borders, reactions,
 * persona, typing presence, and rich reply formatting.
 * By Dev-Ntando
 */
'use strict';

const { chatAI } = require('../../utils/api');
const config     = require('../../config');

// ── Style constants ────────────────────────────────────────────────────────────
const TOP    = '╔══〔 🤖 〕══════════════════════╗';
const BOT    = '╚══〔 ⚡ 〕══════════════════════╝';
const DIVL   = '┌─────────────────────────────────┐';
const DIVR   = '└─────────────────────────────────┘';
const SEP    = '▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬';
const THIN   = '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄';

// ── Persona tag ───────────────────────────────────────────────────────────────
const PERSONA = `You are *Nova* 🤖, the AI soul of *${config.botName}* — a modded WhatsApp bot by Dev-Ntando. You are witty, confident, and very helpful. Your replies are clear and conversational. Never say you are ChatGPT or any other AI brand. Always respond as Nova.`;

// ── Random "thinking" status lines ────────────────────────────────────────────
const THINKING = [
  '🧠 _Nova is thinking..._',
  '⚡ _Processing your query..._',
  '🔍 _Searching the multiverse..._',
  '💡 _Nova is cooking something up..._',
  '🌐 _Connecting to the AI core..._',
  '🤖 _Calculating the best answer..._',
];

// ── Random footer signatures ──────────────────────────────────────────────────
const FOOTERS = [
  `⚡ *Nova AI* · ${config.botName} v${config.botVersion}`,
  `🤖 _Powered by Nova · built by Dev-Ntando_`,
  `✨ *NovaSpark AI* · Always online, always sharp`,
  `🌟 _Nova never sleeps_ · ${config.botName}`,
  `💎 *Nova* — Your modded AI companion`,
];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// ── Format the final AI reply in modded-WA style ──────────────────────────────
function formatReply(query, answer, sender) {
  const senderTag = sender ? `@${sender.split('@')[0].split(':')[0]}` : 'User';
  const time = new Date().toLocaleTimeString('en-ZA', {
    timeZone: config.timezone || 'Africa/Harare',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });

  // Break answer into paragraphs and re-indent with ▸
  const body = answer
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => `▸ ${line}`)
    .join('\n');

  return [
    TOP,
    `║  🤖  *N O V A   A I*   ·   ${config.botName}`,
    BOT,
    ``,
    DIVL,
    `│  💬 *Question by* ${senderTag}`,
    `│  _${query}_`,
    DIVR,
    ``,
    SEP,
    ``,
    body,
    ``,
    THIN,
    ``,
    `🕐 _${time}_   ·   ${pick(FOOTERS)}`,
  ].join('\n');
}

// ── Usage card ────────────────────────────────────────────────────────────────
function usageCard() {
  const P = config.prefix;
  return [
    TOP,
    `║  🤖  *N O V A   A I*   ·   ${config.botName}`,
    BOT,
    ``,
    `❓ *How to use Nova AI:*`,
    THIN,
    `  ╰┈➤ *${P}ask* _What is quantum computing?_`,
    `  ╰┈➤ *${P}ai*  _Write me a rap about coding_`,
    `  ╰┈➤ *${P}chat* _Tell me a fun story_`,
    `  ╰┈➤ *${P}gpt* _Explain black holes simply_`,
    ``,
    `💡 _Just ask Nova anything — science, jokes, stories, advice, code..._`,
    ``,
    SEP,
    `_⚡ Nova is always online · ${config.botName}_`,
  ].join('\n');
}

// ── Main handler ──────────────────────────────────────────────────────────────
module.exports = async (sock, msg, args) => {
  const jid    = msg.key.remoteJid;
  const sender = msg.key.participant || msg.key.remoteJid;
  const query  = args.join(' ').trim();

  // No query — show usage card
  if (!query) {
    return sock.sendMessage(jid, { text: usageCard() }, { quoted: msg });
  }

  // 1️⃣  React with ⏳ immediately so the user sees activity
  try {
    await sock.sendMessage(jid, {
      react: { text: '⏳', key: msg.key },
    });
  } catch {}

  // 2️⃣  Show composing presence
  await sock.sendPresenceUpdate('composing', jid);

  // 3️⃣  Send a "thinking" status message
  const thinkingMsg = await sock.sendMessage(
    jid,
    { text: pick(THINKING) },
    { quoted: msg }
  ).catch(() => null);

  // 4️⃣  Call the AI with Nova persona
  const answer = await chatAI(query, PERSONA);

  // 5️⃣  Delete the thinking message (clean modded-WA feel)
  if (thinkingMsg?.key) {
    try { await sock.sendMessage(jid, { delete: thinkingMsg.key }); } catch {}
  }

  // 6️⃣  Stop composing
  await sock.sendPresenceUpdate('paused', jid);

  // 7️⃣  Send the styled reply
  await sock.sendMessage(
    jid,
    { text: formatReply(query, answer, sender) },
    { quoted: msg }
  );

  // 8️⃣  React with ✅ on the original message
  try {
    await sock.sendMessage(jid, {
      react: { text: '✅', key: msg.key },
    });
  } catch {}
};

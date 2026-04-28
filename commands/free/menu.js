'use strict';
const config = require('../../config');

module.exports = async (sock, msg) => {
  const p = config.prefix;
  const text = `╔══════════════════════════════╗
⚡  *NovaSpark Mini v${config.botVersion}*
    By Dev-Ntando
╚══════════════════════════════╝

*🤖 AI Commands*
${p}ask <question>   — Ask AI anything
${p}ai <question>    — Same as ask
${p}chat <message>   — Chat with bot

*🛠️ Tools*
${p}qr <text>        — Generate QR code
${p}fact             — Random fun fact
${p}joke             — Random joke
${p}quote            — Motivational quote

*👥 Group Admin*
${p}antilink on/off  — Block group links
${p}welcome on/off   — Welcome new members
${p}kick @user       — Remove from group
${p}mute / unmute    — Mute/unmute group
${p}tagall           — Tag all members
${p}groupinfo        — Group statistics

*⚙️ Owner*
${p}botstats         — Bot runtime info
${p}broadcast <msg>  — Broadcast message

*ℹ️ Info*
${p}menu             — Show this menu
${p}ping             — Check bot latency

_Prefix: *${p}* | Bot: *${config.botName}*_`;

  await sock.sendMessage(msg.key.remoteJid, { text });
};

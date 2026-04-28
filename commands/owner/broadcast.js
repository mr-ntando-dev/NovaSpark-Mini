'use strict';

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  const text = args.join(' ').trim();
  if (!text) return sock.sendMessage(jid, { text: '❓ Usage: `.broadcast <message>`' });

  try {
    const chats   = await sock.groupFetchAllParticipating();
    const groups  = Object.keys(chats);
    let sent = 0, failed = 0;

    for (const gid of groups) {
      try {
        await sock.sendMessage(gid, { text: `📢 *Broadcast*\n\n${text}` });
        sent++;
        await new Promise(r => setTimeout(r, 500)); // throttle
      } catch { failed++; }
    }

    await sock.sendMessage(jid, {
      text: `📢 Broadcast sent!\n✅ Delivered: *${sent}*\n❌ Failed: *${failed}*`,
    });
  } catch (e) {
    await sock.sendMessage(jid, { text: `⚠️ Broadcast failed: ${e.message}` });
  }
};

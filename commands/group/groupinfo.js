'use strict';

module.exports = async (sock, msg) => {
  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return sock.sendMessage(jid, { text: '⚠️ Groups only.' });

  try {
    const meta    = await sock.groupMetadata(jid);
    const admins  = meta.participants.filter(p => p.admin).length;
    const members = meta.participants.length;
    const created = new Date(meta.creation * 1000).toLocaleDateString('en-ZA');
    const desc    = meta.desc ? `\n📝 ${meta.desc.toString().slice(0, 100)}` : '';

    await sock.sendMessage(jid, {
      text: `📊 *Group Info*\n\n👥 Name: *${meta.subject}*${desc}\n\n🔢 Members: *${members}*\n👑 Admins: *${admins}*\n📅 Created: *${created}*\n🆔 ID: \`${jid}\``,
    }, { quoted: msg });
  } catch (e) {
    await sock.sendMessage(jid, { text: `⚠️ Failed: ${e.message}` });
  }
};

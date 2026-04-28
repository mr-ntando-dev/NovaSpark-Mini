'use strict';

module.exports = async (sock, msg) => {
  const start = Date.now();
  await sock.sendMessage(msg.key.remoteJid, { text: '⚡ Pong!' }, { quoted: msg });
  const latency = Date.now() - start;
  await sock.sendMessage(msg.key.remoteJid, {
    text: `🏓 *Pong!*\n⚡ Latency: *${latency}ms*\n🕐 Uptime: *${Math.floor(process.uptime() / 60)}m ${Math.floor(process.uptime() % 60)}s*`,
  }, { quoted: msg });
};

'use strict';
const config = require('../../config');
const os     = require('os');

module.exports = async (sock, msg) => {
  const jid     = msg.key.remoteJid;
  const uptime  = process.uptime();
  const h       = Math.floor(uptime / 3600);
  const m       = Math.floor((uptime % 3600) / 60);
  const s       = Math.floor(uptime % 60);
  const mem     = process.memoryUsage();
  const memMB   = (mem.heapUsed / 1024 / 1024).toFixed(1);
  const freeGB  = (os.freemem() / 1024 / 1024 / 1024).toFixed(2);
  const totalGB = (os.totalmem() / 1024 / 1024 / 1024).toFixed(2);
  const cpus    = os.cpus()[0]?.model || 'N/A';
  const platform = os.platform();

  await sock.sendMessage(jid, {
    text: `📊 *${config.botName} Stats*\n\n` +
          `⏱️ Uptime: *${h}h ${m}m ${s}s*\n` +
          `💾 Heap Used: *${memMB} MB*\n` +
          `🖥️ RAM: *${freeGB} / ${totalGB} GB free*\n` +
          `⚙️ CPU: ${cpus.slice(0, 35)}\n` +
          `🐧 Platform: ${platform}\n` +
          `📦 Node.js: ${process.version}\n` +
          `🤖 Bot Version: v${config.botVersion}`,
  }, { quoted: msg });
};

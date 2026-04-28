/**
 * ⚡ NovaSpark Mini v2.0.0 — Bot Stats
 * .botstats / .stats
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');
const os     = require('os');

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

module.exports = async (sock, msg, args, ctx) => {
  const jid    = msg.key.remoteJid;
  if (!ctx.isOwner) return sock.sendMessage(jid, { text: `❌ *Owner only command.*` }, { quoted: msg });

  const uptime = process.uptime();
  const h = Math.floor(uptime / 3600);
  const m = Math.floor((uptime % 3600) / 60);
  const s = Math.floor(uptime % 60);
  const mem     = process.memoryUsage();
  const freeGB  = (os.freemem() / 1024 ** 3).toFixed(2);
  const totalGB = (os.totalmem() / 1024 ** 3).toFixed(2);
  const usedPct = (100 - (os.freemem() / os.totalmem()) * 100).toFixed(1);
  const cpuModel = os.cpus()[0]?.model?.slice(0, 38) || 'N/A';
  const cpuCount = os.cpus().length;
  const loadAvg  = os.loadavg().map(l => l.toFixed(2)).join(' / ');

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  📊  B O T   S T A T S          ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `🤖 *${config.botName}* v${config.botVersion}`,
      `👑 *Owner:* ${config.ownerName}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `⏱️  *Uptime:*      ${h}h ${m}m ${s}s`,
      `📦 *Node.js:*     ${process.version}`,
      `🐧 *Platform:*    ${os.platform()} (${os.arch()})`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `💾 *Heap Used:*   ${formatBytes(mem.heapUsed)}`,
      `💾 *Heap Total:*  ${formatBytes(mem.heapTotal)}`,
      `🖥️  *RAM:*         ${freeGB} / ${totalGB} GB (${usedPct}% used)`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `⚙️  *CPU:*         ${cpuModel}`,
      `🔢 *CPU Cores:*   ${cpuCount}`,
      `📈 *Load Avg:*    ${loadAvg}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_⚡ ${config.botName} · Running strong_`,
    ].join('\n'),
  }, { quoted: msg });
};

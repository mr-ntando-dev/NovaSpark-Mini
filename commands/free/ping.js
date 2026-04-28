/**
 * ⚡ NovaSpark Mini v2.0.0 — Ping / Latency Check
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');
const os     = require('os');

module.exports = async (sock, msg) => {
  const jid   = msg.key.remoteJid;
  const start = Date.now();

  // Send initial message to measure round-trip
  await sock.sendMessage(jid, { text: '⚡ _Checking latency..._' }, { quoted: msg });

  const latency = Date.now() - start;
  const uptime  = process.uptime();
  const h = Math.floor(uptime / 3600);
  const m = Math.floor((uptime % 3600) / 60);
  const s = Math.floor(uptime % 60);
  const memMB   = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1);
  const freeGB  = (os.freemem() / 1024 / 1024 / 1024).toFixed(2);

  const bar = latency < 200 ? '🟢 Excellent' : latency < 500 ? '🟡 Good' : '🔴 Slow';

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🏓  P I N G   R E S U L T S    ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `⚡ *Response:* ${latency}ms  ${bar}`,
      `⏱️  *Uptime:*  ${h}h ${m}m ${s}s`,
      `💾 *Heap:*    ${memMB} MB`,
      `🖥️  *Free RAM:* ${freeGB} GB`,
      `📦 *Node.js:* ${process.version}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_⚡ ${config.botName} v${config.botVersion} · Online_`,
    ].join('\n'),
  }, { quoted: msg });
};

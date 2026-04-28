/**
 * ⚡ NovaSpark Mini v2.0.0 — Current Time
 * .time [timezone]
 * By Dev-Ntando
 */
'use strict';
const config = require('../../config');

const ZONES = {
  // Africa
  harare: 'Africa/Harare',    zimbabwe: 'Africa/Harare',
  joburg: 'Africa/Johannesburg', sa: 'Africa/Johannesburg', southafrica: 'Africa/Johannesburg',
  nairobi: 'Africa/Nairobi',  kenya: 'Africa/Nairobi',
  lagos: 'Africa/Lagos',      nigeria: 'Africa/Lagos',
  cairo: 'Africa/Cairo',      egypt: 'Africa/Cairo',
  accra: 'Africa/Accra',      ghana: 'Africa/Accra',
  // America
  newyork: 'America/New_York', nyc: 'America/New_York', est: 'America/New_York',
  la: 'America/Los_Angeles',   pst: 'America/Los_Angeles',
  chicago: 'America/Chicago',  cst: 'America/Chicago',
  // Europe
  london: 'Europe/London',    uk: 'Europe/London',
  paris: 'Europe/Paris',      france: 'Europe/Paris',
  berlin: 'Europe/Berlin',    germany: 'Europe/Berlin',
  moscow: 'Europe/Moscow',    russia: 'Europe/Moscow',
  // Asia
  dubai: 'Asia/Dubai',        uae: 'Asia/Dubai',
  india: 'Asia/Kolkata',      ist: 'Asia/Kolkata',
  china: 'Asia/Shanghai',     beijing: 'Asia/Shanghai',
  tokyo: 'Asia/Tokyo',        japan: 'Asia/Tokyo',
  // UTC
  utc: 'UTC',
};

module.exports = async (sock, msg, args) => {
  const jid = msg.key.remoteJid;
  const tzArg = (args[0] || '').toLowerCase().replace(/\s+/g, '');
  const tz = ZONES[tzArg] || config.timezone;

  let dateStr;
  try {
    dateStr = new Date().toLocaleString('en-US', {
      timeZone: tz,
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
    });
  } catch {
    return sock.sendMessage(jid, {
      text: `❌ *Unknown timezone:* \`${args[0]}\`\n_Try: harare, london, dubai, newyork, lagos, nairobi, india..._`,
    }, { quoted: msg });
  }

  const tzLabel = tzArg ? (ZONES[tzArg] || tz) : tz;

  await sock.sendMessage(jid, {
    text: [
      `╔══════════════════════════════════╗`,
      `║  🕐  C U R R E N T   T I M E    ║`,
      `╚══════════════════════════════════╝`,
      ``,
      `🌍 *Timezone:* ${tzLabel}`,
      `📅 *Date & Time:*`,
      `  ${dateStr}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `_Tip: \`${config.prefix}time london\` · \`${config.prefix}time dubai\` · \`${config.prefix}time newyork\`_`,
    ].join('\n'),
  }, { quoted: msg });
};

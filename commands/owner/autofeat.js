/**
 * ⚡ NovaSpark Mini — Auto-Features Command Hub (Owner only)
 *
 * Master controller for all background auto-features.
 *
 * Commands:
 *   .autofeat               — show full status dashboard
 *   .autobio on/off [mins]  — auto bio rotation
 *   .autobio add <text>     — add a bio message
 *   .autobio list           — list all bio messages
 *   .autobio clear          — reset to defaults
 *   .autostatus on/off [hrs]
 *   .autostatus add <text>
 *   .autopresence on/off [startHour] [endHour]
 *   .autogreeting on/off
 *   .autogreeting addtarget <jid>
 *   .autogreeting morning <text>
 *   .autogreeting evening <text>
 *   .autoreact on/off
 *   .autoaway on/off [thresholdMins]
 *   .autoaway msg <message>
 *   .autoclean on/off
 *
 * By Dev-Ntando / NovaSpark Mini
 */
'use strict';

const config   = require('../../config');
const autoFeat = require('../../utils/autofeatures');

function parseOnOff(val) {
  if (!val) return null;
  const v = val.toLowerCase();
  if (v === 'on'  || v === 'enable'  || v === '1') return true;
  if (v === 'off' || v === 'disable' || v === '0') return false;
  return null;
}

function ok(sock, jid, msg, label, on) {
  return sock.sendMessage(jid, {
    text: `${on ? '✅' : '🔴'} *${label}* is now *${on ? 'enabled' : 'disabled'}*.\n_⚡ NovaSpark Auto-Features_`,
  }, { quoted: msg });
}

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  const P   = config.prefix;
  const cmd = (ctx?.cmd || '').toLowerCase();

  if (!ctx.isOwner) {
    return sock.sendMessage(jid, { text: `❌ *Owner only command.*` }, { quoted: msg });
  }

  // ── .autofeat / .autofeatures — full dashboard ─────────────────────────────
  if (cmd === 'autofeat' || cmd === 'autofeatures' || cmd === 'af') {
    return sock.sendMessage(jid, { text: autoFeat.statusText(P) }, { quoted: msg });
  }

  // ── .autobio ───────────────────────────────────────────────────────────────
  if (cmd === 'autobio') {
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'add') {
      const text = args.slice(1).join(' ');
      if (!text) return sock.sendMessage(jid, { text: `⚠️ Usage: ${P}autobio add <text>` }, { quoted: msg });
      const f = autoFeat.getFeature('autoBio');
      f.messages.push(text);
      autoFeat.setFeature('autoBio', { messages: f.messages });
      return sock.sendMessage(jid, {
        text: `✅ Bio message added!\n\n_"${text}"_\n\n📝 Total: ${f.messages.length} messages\n_⚡ NovaSpark Mini_`,
      }, { quoted: msg });
    }

    if (sub === 'list') {
      const msgs = autoFeat.getFeature('autoBio').messages;
      const lines = [`🪪 *Auto-Bio Messages (${msgs.length}):*`, ``];
      msgs.forEach((m, i) => lines.push(`${i + 1}. _${m}_`));
      lines.push(``, `_⚡ NovaSpark Mini_`);
      return sock.sendMessage(jid, { text: lines.join('\n') }, { quoted: msg });
    }

    if (sub === 'clear') {
      autoFeat.setFeature('autoBio', { messages: [`⚡ ${config.botName} is online!`], index: 0 });
      return sock.sendMessage(jid, { text: `🧹 Bio messages reset to default.\n_⚡ NovaSpark Mini_` }, { quoted: msg });
    }

    const on = parseOnOff(args[0]);
    if (on === null) {
      const f = autoFeat.getFeature('autoBio');
      return sock.sendMessage(jid, {
        text: [
          `╔══════════════════════════════════╗`,
          `║  🪪  A U T O - B I O            ║`,
          `╚══════════════════════════════════╝`,
          ``,
          `Automatically rotates your WhatsApp bio every N minutes.`,
          ``,
          `📊 *Status:* ${f.enabled ? '🟢 ON' : '🔴 OFF'}`,
          `⏱️  *Interval:* ${f.intervalMins} mins`,
          `📝 *Messages:* ${f.messages.length}`,
          ``,
          `📌 *Usage:*`,
          `  ${P}autobio on/off`,
          `  ${P}autobio on [intervalMins]`,
          `  ${P}autobio add <text>`,
          `  ${P}autobio list`,
          `  ${P}autobio clear`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.intervalMins = Math.max(1, parseInt(args[1], 10));
    autoFeat.setFeature('autoBio', patch);
    require('../../utils/autofeatures').restartFeature('autoBio');
    return ok(sock, jid, msg, '🪪 Auto-Bio', on);
  }

  // ── .autostatus ────────────────────────────────────────────────────────────
  if (cmd === 'autostatus') {
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'add') {
      const text = args.slice(1).join(' ');
      if (!text) return sock.sendMessage(jid, { text: `⚠️ Usage: ${P}autostatus add <text>` }, { quoted: msg });
      const f = autoFeat.getFeature('autoStatus');
      f.messages.push(text);
      autoFeat.setFeature('autoStatus', { messages: f.messages });
      return sock.sendMessage(jid, {
        text: `✅ Status message added!\n_"${text}"_\nTotal: ${f.messages.length}\n_⚡ NovaSpark Mini_`,
      }, { quoted: msg });
    }

    if (sub === 'list') {
      const msgs = autoFeat.getFeature('autoStatus').messages;
      const lines = [`📢 *Auto-Status Messages (${msgs.length}):*`, ``];
      msgs.forEach((m, i) => lines.push(`${i + 1}. _${m}_`));
      return sock.sendMessage(jid, { text: lines.join('\n') }, { quoted: msg });
    }

    const on = parseOnOff(args[0]);
    if (on === null) {
      const f = autoFeat.getFeature('autoStatus');
      return sock.sendMessage(jid, {
        text: [
          `📢 *Auto-Status:* ${f.enabled ? '🟢 ON' : '🔴 OFF'}`,
          `⏱️  Every ${f.intervalHours}h  ·  ${f.messages.length} messages`,
          ``,
          `${P}autostatus on/off [hours]`,
          `${P}autostatus add <text>`,
          `${P}autostatus list`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.intervalHours = Math.max(1, parseInt(args[1], 10));
    autoFeat.setFeature('autoStatus', patch);
    autoFeat.restartFeature('autoStatus');
    return ok(sock, jid, msg, '📢 Auto-Status', on);
  }

  // ── .autopresence ─────────────────────────────────────────────────────────
  if (cmd === 'autopresence') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      const f = autoFeat.getFeature('autoPresence');
      return sock.sendMessage(jid, {
        text: [
          `🟢 *Auto-Presence:* ${f.enabled ? '🟢 ON' : '🔴 OFF'}`,
          `⏱️  Active hours: ${f.activeHours.start}:00–${f.activeHours.end}:00`,
          `   Ping every ${f.intervalSecs}s`,
          ``,
          `${P}autopresence on/off [startHour] [endHour]`,
          `_Keeps bot appearing online during active hours._`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    const h = { ...autoFeat.getFeature('autoPresence').activeHours };
    if (args[1] && !isNaN(args[1])) h.start = parseInt(args[1], 10);
    if (args[2] && !isNaN(args[2])) h.end   = parseInt(args[2], 10);
    patch.activeHours = h;
    autoFeat.setFeature('autoPresence', patch);
    autoFeat.restartFeature('autoPresence');
    return ok(sock, jid, msg, '🟢 Auto-Presence', on);
  }

  // ── .autogreeting ─────────────────────────────────────────────────────────
  if (cmd === 'autogreeting') {
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'addtarget') {
      const target = args[1];
      if (!target) return sock.sendMessage(jid, { text: `⚠️ Usage: ${P}autogreeting addtarget <JID or phone>` }, { quoted: msg });
      const jidTarget = target.includes('@') ? target : target.replace(/\D/g, '') + '@s.whatsapp.net';
      const f = autoFeat.getFeature('autoGreeting');
      if (!f.targets.includes(jidTarget)) {
        f.targets.push(jidTarget);
        autoFeat.setFeature('autoGreeting', { targets: f.targets });
      }
      return sock.sendMessage(jid, { text: `✅ Added target: *${jidTarget}*\nTotal: ${f.targets.length}\n_⚡ NovaSpark Mini_` }, { quoted: msg });
    }

    if (sub === 'morning') {
      const text = args.slice(1).join(' ');
      if (!text) return sock.sendMessage(jid, { text: `⚠️ Usage: ${P}autogreeting morning <text>` }, { quoted: msg });
      autoFeat.setFeature('autoGreeting', { morningMsg: text });
      return sock.sendMessage(jid, { text: `✅ Morning greeting updated!\n_"${text}"_` }, { quoted: msg });
    }

    if (sub === 'evening') {
      const text = args.slice(1).join(' ');
      if (!text) return sock.sendMessage(jid, { text: `⚠️ Usage: ${P}autogreeting evening <text>` }, { quoted: msg });
      autoFeat.setFeature('autoGreeting', { eveningMsg: text });
      return sock.sendMessage(jid, { text: `✅ Evening greeting updated!\n_"${text}"_` }, { quoted: msg });
    }

    const on = parseOnOff(args[0]);
    if (on === null) {
      const f = autoFeat.getFeature('autoGreeting');
      return sock.sendMessage(jid, {
        text: [
          `👋 *Auto-Greeting:* ${f.enabled ? '🟢 ON' : '🔴 OFF'}`,
          `🌅 Morning: ${f.morningHour}:00   🌆 Evening: ${f.eveningHour}:00`,
          `📍 Targets: ${f.targets.length} chats`,
          ``,
          `${P}autogreeting on/off`,
          `${P}autogreeting addtarget <number>`,
          `${P}autogreeting morning <text>`,
          `${P}autogreeting evening <text>`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.morningHour = parseInt(args[1], 10);
    if (args[2] && !isNaN(args[2])) patch.eveningHour = parseInt(args[2], 10);
    autoFeat.setFeature('autoGreeting', patch);
    autoFeat.restartFeature('autoGreeting');
    return ok(sock, jid, msg, '👋 Auto-Greeting', on);
  }

  // ── .autoreact ────────────────────────────────────────────────────────────
  if (cmd === 'autoreact' || cmd === 'autoreactall') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      const f = autoFeat.getFeature('autoReactAll');
      return sock.sendMessage(jid, {
        text: [
          `⚡ *Auto-React All:* ${f.enabled ? '🟢 ON' : '🔴 OFF'}`,
          `Emojis: ${f.emojis.join(' ')}`,
          ``,
          `${P}autoreact on/off`,
          `_Reacts to every message with a random emoji._`,
        ].join('\n'),
      }, { quoted: msg });
    }
    autoFeat.setFeature('autoReactAll', { enabled: on });
    return ok(sock, jid, msg, '⚡ Auto-React All', on);
  }

  // ── .autoaway ─────────────────────────────────────────────────────────────
  if (cmd === 'autoaway') {
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'msg') {
      const text = args.slice(1).join(' ');
      if (!text) return sock.sendMessage(jid, { text: `⚠️ Usage: ${P}autoaway msg <message>` }, { quoted: msg });
      autoFeat.setFeature('autoAway', { message: text });
      return sock.sendMessage(jid, { text: `✅ Away message updated!\n_"${text}"_` }, { quoted: msg });
    }

    const on = parseOnOff(args[0]);
    if (on === null) {
      const f = autoFeat.getFeature('autoAway');
      return sock.sendMessage(jid, {
        text: [
          `💬 *Auto-Away:* ${f.enabled ? '🟢 ON' : '🔴 OFF'}`,
          `Threshold: ${f.thresholdMins} mins`,
          ``,
          `${P}autoaway on/off [minutes]`,
          `${P}autoaway msg <custom message>`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.thresholdMins = Math.max(1, parseInt(args[1], 10));
    autoFeat.setFeature('autoAway', patch);
    return ok(sock, jid, msg, '💬 Auto-Away', on);
  }

  // ── .autoclean ────────────────────────────────────────────────────────────
  if (cmd === 'autoclean' || cmd === 'autocleandb') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      const f = autoFeat.getFeature('autoCleanDB');
      return sock.sendMessage(jid, {
        text: [
          `🧹 *Auto-Clean DB:* ${f.enabled ? '🟢 ON' : '🔴 OFF'}`,
          `Runs every ${f.intervalDays} days.`,
          ``,
          `${P}autoclean on/off [days]`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.intervalDays = Math.max(1, parseInt(args[1], 10));
    autoFeat.setFeature('autoCleanDB', patch);
    autoFeat.restartFeature('autoCleanDB');
    return ok(sock, jid, msg, '🧹 Auto-Clean DB', on);
  }

  // ── .autoread ─────────────────────────────────────────────────────────────
  if (cmd === 'autoread') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `👁️ *Auto-Read:* ${config.autoRead ? '🟢 ON' : '🔴 OFF'}`,
          ``,
          `Automatically marks every incoming message as read (blue ticks).`,
          ``,
          `📌 *Usage:*  \`${P}autoread on/off\``,
          ``,
          `⚠️ _Changes take effect immediately but do not survive restart._`,
          `   _To make it permanent, set_ \`AUTO_READ=false\` _in your env._`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    config.autoRead = on;
    return ok(sock, jid, msg, '👁️ Auto-Read', on);
  }

  // ── .autotyping ───────────────────────────────────────────────────────────
  if (cmd === 'autotyping' || cmd === 'autocompose') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `⌨️ *Auto-Typing:* ${config.autoTyping ? '🟢 ON' : '🔴 OFF'}`,
          ``,
          `Shows "typing…" indicator before each bot reply.`,
          ``,
          `📌 *Usage:*  \`${P}autotyping on/off\``,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    config.autoTyping = on;
    return ok(sock, jid, msg, '⌨️ Auto-Typing', on);
  }

  // ── .antispam ─────────────────────────────────────────────────────────────
  if (cmd === 'antispam') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `🚫 *Anti-Spam:* ${config.antiSpam ? '🟢 ON' : '🔴 OFF'}`,
          ``,
          `Rate limit: ${config.antiSpamLimit} messages / ${config.antiSpamWindow}s per user.`,
          ``,
          `📌 *Usage:*`,
          `  \`${P}antispam on/off\``,
          `  \`${P}antispam on [limit] [windowSecs]\``,
          `  _example:_ \`${P}antispam on 5 10\``,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    config.antiSpam = on;
    if (args[1] && !isNaN(args[1])) config.antiSpamLimit  = Math.max(1, parseInt(args[1], 10));
    if (args[2] && !isNaN(args[2])) config.antiSpamWindow = Math.max(1, parseInt(args[2], 10));
    return ok(sock, jid, msg, '🚫 Anti-Spam', on);
  }

  // ── .autostatusview ───────────────────────────────────────────────────────
  if (cmd === 'autostatusview' || cmd === 'statusview' || cmd === 'autostatus-view') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `👀 *Auto Status View:* ${config.autoStatusView ? '🟢 ON' : '🔴 OFF'}`,
          ``,
          `Automatically views all contacts' WhatsApp statuses.`,
          ``,
          `📌 *Usage:*  \`${P}autostatusview on/off\``,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    config.autoStatusView = on;
    return ok(sock, jid, msg, '👀 Auto Status View', on);
  }

  // ── Fallback: show dashboard ───────────────────────────────────────────────
  return sock.sendMessage(jid, { text: autoFeat.statusText(P) }, { quoted: msg });
};

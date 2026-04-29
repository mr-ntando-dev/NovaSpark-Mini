/**
 * ⚡ NovaSpark Mini — Auto-Protect Command Hub (Owner only)
 *
 * Single entry-point for all auto-protection feature toggles.
 * Dispatches to autoprotect.js utility methods.
 *
 * Commands:
 *   .autoprotect              — show full status dashboard
 *   .antiraid  on/off [limit] [window] [action]
 *   .antiflood on/off [limit] [window] [action]
 *   .antidelete on/off [dm/nogroup/group]
 *   .nightmode  on/off [startHour] [endHour]
 *   .memberveto on/off [minutes] [kick/warn]
 *   .ghostmode  on/off
 *   .antifake   on/off
 *   .autowarnkick on/off [maxWarns]
 *
 * By Dev-Ntando / NovaSpark Mini
 */
'use strict';

const ap     = require('../../utils/autoprotect');
const config = require('../../config');

// ── Helper: parse on/off ────────────────────────────────────────────────────────
function parseOnOff(val) {
  if (!val) return null;
  const v = val.toLowerCase();
  if (v === 'on'  || v === 'enable'  || v === '1') return true;
  if (v === 'off' || v === 'disable' || v === '0') return false;
  return null;
}

function ok(sock, jid, msg, feature, on) {
  return sock.sendMessage(jid, {
    text: `${on ? '✅' : '🔴'} *${feature}* has been *${on ? 'enabled' : 'disabled'}*.\n_⚡ NovaSpark Auto-Protect_`,
  }, { quoted: msg });
}

function err(sock, jid, msg, text) {
  return sock.sendMessage(jid, {
    text: `❌ *Error:* ${text}`,
  }, { quoted: msg });
}

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  const P   = config.prefix;

  // Sub-command is injected by handler as the command name that was matched
  const cmd = (ctx?.cmd || '').toLowerCase();

  // ── .autoprotect / .ap — full status ───────────────────────────────────────
  if (cmd === 'autoprotect' || cmd === 'ap' || cmd === 'autostatus') {
    return sock.sendMessage(jid, { text: ap.statusText(P) }, { quoted: msg });
  }

  // ── .antiraid ──────────────────────────────────────────────────────────────
  if (cmd === 'antiraid') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `🚨 *Anti-Raid Settings*`,
          ``,
          `📌 *Usage:*`,
          `  ${P}antiraid on/off`,
          `  ${P}antiraid on [joinLimit] [windowSec] [action]`,
          ``,
          `  *action:* mute (default) | kick | alert`,
          `  *example:* \`${P}antiraid on 5 30 kick\``,
          ``,
          `📊 *Current:* ${ap.getFeature('antiRaid').enabled ? '🟢 ON' : '🔴 OFF'}`,
          `   Limit: ${ap.getFeature('antiRaid').joinLimit} joins / ${ap.getFeature('antiRaid').joinWindow}s`,
          `   Action: ${ap.getFeature('antiRaid').action}`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.joinLimit  = parseInt(args[1], 10);
    if (args[2] && !isNaN(args[2])) patch.joinWindow = parseInt(args[2], 10);
    const validActions = ['mute', 'kick', 'alert'];
    if (args[3] && validActions.includes(args[3].toLowerCase())) patch.action = args[3].toLowerCase();
    ap.setFeature('antiRaid', patch);
    return ok(sock, jid, msg, '🚨 Anti-Raid', on);
  }

  // ── .antiflood ─────────────────────────────────────────────────────────────
  if (cmd === 'antiflood') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `🌊 *Anti-Flood Settings*`,
          ``,
          `📌 *Usage:*`,
          `  ${P}antiflood on/off`,
          `  ${P}antiflood on [msgLimit] [windowSec] [action]`,
          ``,
          `  *action:* mute (default) | warn | delete`,
          `  *example:* \`${P}antiflood on 10 5 mute\``,
          ``,
          `📊 *Current:* ${ap.getFeature('antiFlood').enabled ? '🟢 ON' : '🔴 OFF'}`,
          `   Limit: ${ap.getFeature('antiFlood').limit} msgs / ${ap.getFeature('antiFlood').window}s`,
          `   Action: ${ap.getFeature('antiFlood').action}`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.limit  = parseInt(args[1], 10);
    if (args[2] && !isNaN(args[2])) patch.window = parseInt(args[2], 10);
    const validA = ['mute', 'warn', 'delete'];
    if (args[3] && validA.includes(args[3].toLowerCase())) patch.action = args[3].toLowerCase();
    ap.setFeature('antiFlood', patch);
    return ok(sock, jid, msg, '🌊 Anti-Flood', on);
  }

  // ── .antidelete ────────────────────────────────────────────────────────────
  if (cmd === 'antidelete') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `🗑️ *Anti-Delete Settings*`,
          ``,
          `📌 *Usage:*`,
          `  ${P}antidelete on/off`,
          `  ${P}antidelete on dm       — DM admins (default)`,
          `  ${P}antidelete on group    — also post in group`,
          `  ${P}antidelete on both     — DM admins + group notice`,
          ``,
          `📊 *Current:* ${ap.getFeature('antiDelete').enabled ? '🟢 ON' : '🔴 OFF'}`,
          `   DM admins: ${ap.getFeature('antiDelete').dmAdmins ? 'yes' : 'no'}`,
          `   Group notice: ${ap.getFeature('antiDelete').notifyGroup ? 'yes' : 'no'}`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    const mode  = (args[1] || '').toLowerCase();
    if (mode === 'dm')    { patch.dmAdmins = true;  patch.notifyGroup = false; }
    if (mode === 'group') { patch.dmAdmins = false; patch.notifyGroup = true;  }
    if (mode === 'both')  { patch.dmAdmins = true;  patch.notifyGroup = true;  }
    ap.setFeature('antiDelete', patch);
    return ok(sock, jid, msg, '🗑️ Anti-Delete', on);
  }

  // ── .nightmode ─────────────────────────────────────────────────────────────
  if (cmd === 'nightmode') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `🌙 *Night Mode Settings*`,
          ``,
          `📌 *Usage:*`,
          `  ${P}nightmode on/off`,
          `  ${P}nightmode on [startHour] [endHour]`,
          ``,
          `  Hours in 24h format (0–23).`,
          `  Overnight supported (e.g. 22 → 6)`,
          `  *example:* \`${P}nightmode on 22 6\``,
          ``,
          `📊 *Current:* ${ap.getFeature('nightMode').enabled ? '🟢 ON' : '🔴 OFF'}`,
          `   Hours: ${ap.getFeature('nightMode').startHour}:00 → ${ap.getFeature('nightMode').endHour}:00`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.startHour = parseInt(args[1], 10);
    if (args[2] && !isNaN(args[2])) patch.endHour   = parseInt(args[2], 10);
    ap.setFeature('nightMode', patch);
    return ok(sock, jid, msg, '🌙 Night Mode', on);
  }

  // ── .memberveto ────────────────────────────────────────────────────────────
  if (cmd === 'memberveto' || cmd === 'newmemberveto' || cmd === 'veto') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `⏳ *Member Veto Settings*`,
          ``,
          `📌 *Usage:*`,
          `  ${P}memberveto on/off`,
          `  ${P}memberveto on [minutes] [kick/warn]`,
          ``,
          `  *minutes:* cooldown period (default 5)`,
          `  *kick:*    remove member if they break the veto`,
          `  *warn:*    warn + delete message (default)`,
          `  *example:* \`${P}memberveto on 10 kick\``,
          ``,
          `📊 *Current:* ${ap.getFeature('newMemberVeto').enabled ? '🟢 ON' : '🔴 OFF'}`,
          `   Cooldown: ${ap.getFeature('newMemberVeto').quietMins} mins`,
          `   Kick on violation: ${ap.getFeature('newMemberVeto').kickOnVio ? 'yes' : 'no'}`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.quietMins = Math.max(1, parseInt(args[1], 10));
    if (args[2] === 'kick') patch.kickOnVio = true;
    if (args[2] === 'warn') patch.kickOnVio = false;
    ap.setFeature('newMemberVeto', patch);
    return ok(sock, jid, msg, '⏳ Member Veto', on);
  }

  // ── .ghostmode ─────────────────────────────────────────────────────────────
  if (cmd === 'ghostmode' || cmd === 'ghost') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      const state = ap.getFeature('ghostMode').enabled;
      return sock.sendMessage(jid, {
        text: [
          `👻 *Ghost Mode*`,
          ``,
          `When enabled: bot *reads messages silently* — no read receipts,`,
          `no typing indicators, no "online" presence. Completely invisible.`,
          ``,
          `📌 *Usage:* ${P}ghostmode on/off`,
          `📊 *Current:* ${state ? '🟢 ON' : '🔴 OFF'}`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    ap.setFeature('ghostMode', { enabled: on });
    return ok(sock, jid, msg, '👻 Ghost Mode', on);
  }

  // ── .antifake ──────────────────────────────────────────────────────────────
  if (cmd === 'antifake' || cmd === 'antifakewa') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `🤖 *Anti-Fake-WA*`,
          ``,
          `Automatically removes numbers that match patterns`,
          `of fake, bot-generated, or test WhatsApp accounts.`,
          ``,
          `📌 *Usage:* ${P}antifake on/off`,
          `📊 *Current:* ${ap.getFeature('antiFakeWA').enabled ? '🟢 ON' : '🔴 OFF'}`,
          ``,
          `⚠️ _Use carefully — may have rare false positives_`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    ap.setFeature('antiFakeWA', { enabled: on });
    return ok(sock, jid, msg, '🤖 Anti-Fake-WA', on);
  }

  // ── .autowarnkick ──────────────────────────────────────────────────────────
  if (cmd === 'autowarnkick' || cmd === 'autowarn') {
    const on = parseOnOff(args[0]);
    if (on === null) {
      return sock.sendMessage(jid, {
        text: [
          `⚠️ *Auto-Warn-Kick*`,
          ``,
          `Automatically kicks members when their warning`,
          `count reaches the configured maximum.`,
          ``,
          `📌 *Usage:*`,
          `  ${P}autowarnkick on/off`,
          `  ${P}autowarnkick on [maxWarns]`,
          `  *example:* \`${P}autowarnkick on 3\``,
          ``,
          `📊 *Current:* ${ap.getFeature('autoWarnKick').enabled ? '🟢 ON' : '🔴 OFF'}`,
          `   Max warnings: ${ap.getFeature('autoWarnKick').maxWarns}`,
          `_⚡ NovaSpark Mini_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    const patch = { enabled: on };
    if (args[1] && !isNaN(args[1])) patch.maxWarns = Math.max(1, parseInt(args[1], 10));
    ap.setFeature('autoWarnKick', patch);
    return ok(sock, jid, msg, '⚠️ Auto-Warn-Kick', on);
  }

  // ── Fallback: show status ──────────────────────────────────────────────────
  return sock.sendMessage(jid, { text: ap.statusText(P) }, { quoted: msg });
};

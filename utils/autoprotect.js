/**
 * ⚡ NovaSpark Mini — Auto-Protection Engine v1.0
 *
 * Premium-grade group & bot protection features, all free.
 *
 * Features:
 *  1. Anti-Raid       — detects mass-joins, auto-mutes group + alerts admins
 *  2. Anti-Flood      — per-group message flood (burst detection, not per-user)
 *  3. Anti-Delete     — re-sends deleted messages to group admins privately
 *  4. Night Mode      — auto group mute between configured hours
 *  5. New Member Veto — quarantine new members for N minutes before they can chat
 *  6. Auto-Kick Bot   — if bot is not admin it gracefully exits after warning
 *  7. Ghost Mode      — bot reads without appearing online (overrides autoRead)
 *  8. Anti-Fake-WA    — detects and removes numbers with suspicious JID patterns
 *  9. Link Preview    — generates a safe preview line for links posted in groups
 * 10. Auto-Warn Kick  — when a user's warning count reaches MAX_WARNINGS they get kicked
 *
 * Settings are persisted alongside WA Protect in database/settings.json under key "autoProtect".
 * All features are disabled by default and toggled via WhatsApp commands (owner/admin only).
 *
 * By Dev-Ntando / NovaSpark Mini
 */
'use strict';

const fs   = require('fs');
const path = require('path');

const SETTINGS_FILE = path.join(__dirname, '..', 'database', 'settings.json');

// ── Default feature flags ──────────────────────────────────────────────────────
const DEFAULTS = {
  antiRaid: {
    enabled:    false,
    joinWindow: 30,   // seconds — window to count joins
    joinLimit:  5,    // max joins before raid detected
    action:     'mute', // 'mute' | 'kick' | 'alert'
  },
  antiFlood: {
    enabled:   false,
    limit:     10,   // messages per window (across the whole group)
    window:    5,    // seconds
    action:    'mute', // 'mute' | 'delete' | 'warn'
  },
  antiDelete: {
    enabled:     false,
    dmAdmins:    true,    // send deleted content to group admins via DM
    notifyGroup: false,   // also post a notice in the group
  },
  nightMode: {
    enabled:   false,
    startHour: 22,  // 10 PM
    endHour:   6,   // 6 AM
    timezone:  'Africa/Harare',
  },
  newMemberVeto: {
    enabled:    false,
    quietMins:  5,   // how long (minutes) new member must wait before messaging
    kickOnVio:  false, // kick if they message during quarantine period
  },
  ghostMode: {
    enabled: false,  // read receipts suppressed, presence hidden
  },
  antiFakeWA: {
    enabled: false,
  },
  autoWarnKick: {
    enabled:  false,
    maxWarns: 3,
  },
};

// ── Disk I/O (shared with waprotect settings.json) ────────────────────────────
function _readAll() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return {};
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
  } catch { return {}; }
}

function _writeAll(data) {
  const dir = path.dirname(SETTINGS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = SETTINGS_FILE + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, SETTINGS_FILE);
  } catch (e) { console.error('[AUTO-PROTECT]', e.message); }
}

// ── In-memory state ───────────────────────────────────────────────────────────
let _cfg = JSON.parse(JSON.stringify(DEFAULTS));

// Per-group raid tracking: Map<groupJid, { joins: number[], muted: bool }>
const _raidMap   = new Map();
// Per-group flood tracking: Map<groupJid, { msgs: number[], muted: bool }>
const _floodMap  = new Map();
// New-member quarantine: Map<memberJid, { joinTime: number, groupJid: string }>
const _vetoMap   = new Map();
// Night mode muted groups: Set<groupJid>
const _nightMuted = new Set();

// ── Load from disk ────────────────────────────────────────────────────────────
(function init() {
  const saved = _readAll();
  if (saved.autoProtect) {
    // Deep-merge so new keys added in DEFAULTS are not lost
    for (const [k, defaults] of Object.entries(DEFAULTS)) {
      _cfg[k] = { ...defaults, ...(saved.autoProtect[k] || {}) };
    }
  }
})();

function _save() {
  const all = _readAll();
  all.autoProtect = _cfg;
  _writeAll(all);
}

// ── Public: get / set ─────────────────────────────────────────────────────────
function getAll()         { return JSON.parse(JSON.stringify(_cfg)); }
function getFeature(name) { return { ..._cfg[name] }; }

function setFeature(name, patch) {
  if (!_cfg[name]) return;
  Object.assign(_cfg[name], patch);
  _save();
}

function toggle(name) {
  if (!_cfg[name]) return false;
  _cfg[name].enabled = !_cfg[name].enabled;
  _save();
  return _cfg[name].enabled;
}

// ── Night Mode ticker ─────────────────────────────────────────────────────────
// Called from index.js on sock ready. Checks every minute if groups need muting.
let _nightInterval = null;

function startNightModeTicker(sock) {
  if (_nightInterval) return;
  _nightInterval = setInterval(async () => {
    if (!_cfg.nightMode.enabled) return;
    const { startHour, endHour, timezone } = _cfg.nightMode;
    const hour = new Date(new Date().toLocaleString('en-US', { timeZone: timezone || 'Africa/Harare' })).getHours();
    const shouldMute = startHour > endHour
      ? (hour >= startHour || hour < endHour)
      : (hour >= startHour && hour < endHour);

    if (!sock) return;
    try {
      const groups = await sock.groupFetchAllParticipating();
      for (const [jid, meta] of Object.entries(groups)) {
        const botJid = sock.user?.id?.replace(/:.*@/, '@') || '';
        const amAdmin = meta.participants.some(p =>
          (p.id === botJid || p.id.split(':')[0] + '@s.whatsapp.net' === botJid) &&
          (p.admin === 'admin' || p.admin === 'superadmin')
        );
        if (!amAdmin) continue;

        if (shouldMute && !_nightMuted.has(jid)) {
          await sock.groupSettingUpdate(jid, 'announcement').catch(() => {});
          _nightMuted.add(jid);
          console.log('[AUTO-PROTECT] Night Mode: muted', jid);
        } else if (!shouldMute && _nightMuted.has(jid)) {
          await sock.groupSettingUpdate(jid, 'not_announcement').catch(() => {});
          _nightMuted.delete(jid);
          console.log('[AUTO-PROTECT] Night Mode: unmuted', jid);
        }
      }
    } catch (e) { console.error('[AUTO-PROTECT] Night ticker error:', e.message); }
  }, 60_000);
}

function stopNightModeTicker() {
  if (_nightInterval) { clearInterval(_nightInterval); _nightInterval = null; }
}

// ── Anti-Raid ──────────────────────────────────────────────────────────────────
/**
 * Call this whenever a member-add event fires in a group.
 * @param {object} sock - Baileys socket
 * @param {string} groupJid - group JID
 * @param {string[]} newMembers - JIDs of members who just joined
 * @param {object} groupMeta - group metadata (participants)
 * @returns {boolean} true if raid was detected & acted on
 */
async function checkAntiRaid(sock, groupJid, newMembers, groupMeta) {
  if (!_cfg.antiRaid.enabled) return false;

  const now = Date.now();
  const { joinWindow, joinLimit, action } = _cfg.antiRaid;

  let entry = _raidMap.get(groupJid) || { joins: [], muted: false };
  // Prune old joins outside the window
  entry.joins = entry.joins.filter(t => now - t < joinWindow * 1000);
  // Add new ones
  newMembers.forEach(() => entry.joins.push(now));
  _raidMap.set(groupJid, entry);

  if (entry.joins.length >= joinLimit && !entry.muted) {
    entry.muted = true;
    console.log('[AUTO-PROTECT] Anti-Raid triggered on', groupJid, '—', entry.joins.length, 'joins in', joinWindow, 's');

    try {
      if (action === 'mute' || action === 'kick') {
        await sock.groupSettingUpdate(groupJid, 'announcement');
      }

      // Build admin @mentions
      const adminJids = (groupMeta?.participants || [])
        .filter(p => p.admin)
        .map(p => p.id);

      const adminMentions = adminJids.map(j => `@${j.split('@')[0]}`).join(' ');

      await sock.sendMessage(groupJid, {
        text: [
          `🚨 *RAID DETECTED — NovaSpark Anti-Raid*`,
          ``,
          `⚡ *${entry.joins.length} members* joined within *${joinWindow}s*.`,
          `🛡️ *Group has been muted* to prevent damage.`,
          ``,
          adminJids.length ? `📢 Admins: ${adminMentions}` : `📢 Admins — please review new members.`,
          ``,
          `_Unmute when safe: *.antiraid off*  |  NovaSpark Mini_`,
        ].join('\n'),
        mentions: adminJids,
      });

      if (action === 'kick') {
        for (const m of newMembers) {
          await sock.groupParticipantsUpdate(groupJid, [m], 'remove').catch(() => {});
        }
        await sock.sendMessage(groupJid, {
          text: `🚫 *${newMembers.length} raider(s) removed.*\n_⚡ NovaSpark Anti-Raid_`,
        });
      }
    } catch (e) { console.error('[AUTO-PROTECT] Anti-Raid action error:', e.message); }
    return true;
  }
  return false;
}

// ── Anti-Flood ────────────────────────────────────────────────────────────────
/**
 * Call on every group message to detect message flooding.
 * @returns {boolean} true if flood was detected
 */
async function checkAntiFlood(sock, msg) {
  if (!_cfg.antiFlood.enabled) return false;

  const jid = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return false;

  const now = Date.now();
  const { limit, window: win, action } = _cfg.antiFlood;

  let entry = _floodMap.get(jid) || { msgs: [] };
  entry.msgs = entry.msgs.filter(t => now - t < win * 1000);
  entry.msgs.push(now);
  _floodMap.set(jid, entry);

  if (entry.msgs.length >= limit) {
    entry.msgs = []; // reset counter
    _floodMap.set(jid, entry);
    console.log('[AUTO-PROTECT] Anti-Flood triggered on', jid);

    try {
      const sender = (msg.key.participant || '').split('@')[0];

      if (action === 'mute') {
        await sock.groupSettingUpdate(jid, 'announcement').catch(() => {});
        await sock.sendMessage(jid, {
          text: `🌊 *Flood detected!*\n⚡ Group has been *temporarily muted*.\n_Unmute when calm — NovaSpark Anti-Flood_`,
        });
        // Auto-unmute after 2 minutes
        setTimeout(async () => {
          await sock.groupSettingUpdate(jid, 'not_announcement').catch(() => {});
          await sock.sendMessage(jid, {
            text: `✅ *Group unmuted.* Flood protection reset.\n_⚡ NovaSpark Anti-Flood_`,
          }).catch(() => {});
        }, 2 * 60 * 1000);

      } else if (action === 'warn') {
        await sock.sendMessage(jid, {
          text: `⚠️ *Flood Warning!* Messages are coming in too fast.\nSlow down or the group will be muted.\n_⚡ NovaSpark Anti-Flood_`,
        });

      } else if (action === 'delete') {
        await sock.sendMessage(jid, { delete: msg.key }).catch(() => {});
      }
    } catch (e) { console.error('[AUTO-PROTECT] Anti-Flood action error:', e.message); }
    return true;
  }
  return false;
}

// ── Anti-Delete ────────────────────────────────────────────────────────────────
/**
 * Call when a message delete notification is received.
 * Retrieves the deleted content and forwards it to admins.
 *
 * @param {object} sock - Baileys socket
 * @param {object} deletedKey - the key of the deleted message
 * @param {object} originalMsg - the original message object (if cached)
 * @param {object} groupMeta - group metadata
 */
async function handleAntiDelete(sock, deletedKey, originalMsg, groupMeta) {
  if (!_cfg.antiDelete.enabled) return;
  if (!deletedKey.remoteJid?.endsWith('@g.us')) return;
  if (!originalMsg) return; // can't recover what we haven't seen

  const jid    = deletedKey.remoteJid;
  const deleter = deletedKey.participant || deletedKey.fromMe && sock.user?.id;
  const delNum  = (deleter || '').split('@')[0].split(':')[0];

  // Build a readable summary of what was deleted
  const body = originalMsg.conversation
            || originalMsg.extendedTextMessage?.text
            || originalMsg.imageMessage?.caption
            || originalMsg.videoMessage?.caption
            || '[media/sticker/voice/other]';

  const notice = [
    `🗑️ *NovaSpark Anti-Delete*`,
    ``,
    `👤 *Deleted by:* @${delNum}`,
    `📝 *Content:*`,
    body.length > 500 ? body.slice(0, 500) + '…' : body,
    ``,
    `_⚡ NovaSpark Mini · Anti-Delete_`,
  ].join('\n');

  try {
    if (_cfg.antiDelete.notifyGroup) {
      await sock.sendMessage(jid, {
        text: notice,
        mentions: [deleter].filter(Boolean),
      });
    }

    if (_cfg.antiDelete.dmAdmins) {
      const admins = (groupMeta?.participants || [])
        .filter(p => p.admin)
        .map(p => p.id);
      for (const adminJid of admins) {
        await sock.sendMessage(adminJid, { text: `[Group: ${groupMeta?.subject || jid}]\n\n` + notice }).catch(() => {});
      }
    }
  } catch (e) { console.error('[AUTO-PROTECT] Anti-Delete error:', e.message); }
}

// ── New Member Veto / Quarantine ──────────────────────────────────────────────
/**
 * Register a new member as quarantined.
 */
function vetoMember(memberJid, groupJid) {
  if (!_cfg.newMemberVeto.enabled) return;
  _vetoMap.set(memberJid, { joinTime: Date.now(), groupJid });
}

/**
 * Check if a message sender is still in quarantine.
 * Returns true (and optionally kicks) if they tried to speak too soon.
 */
async function checkVeto(sock, msg) {
  if (!_cfg.newMemberVeto.enabled) return false;

  const jid    = msg.key.remoteJid;
  if (!jid?.endsWith('@g.us')) return false;

  const sender = msg.key.participant || '';
  const entry  = _vetoMap.get(sender);
  if (!entry || entry.groupJid !== jid) return false;

  const minsElapsed = (Date.now() - entry.joinTime) / 60000;
  if (minsElapsed >= _cfg.newMemberVeto.quietMins) {
    _vetoMap.delete(sender);
    return false;
  }

  const remaining = Math.ceil(_cfg.newMemberVeto.quietMins - minsElapsed);
  const num       = sender.split('@')[0].split(':')[0];

  try {
    await sock.sendMessage(jid, { delete: msg.key }).catch(() => {});

    if (_cfg.newMemberVeto.kickOnVio) {
      await sock.groupParticipantsUpdate(jid, [sender], 'remove').catch(() => {});
      await sock.sendMessage(jid, {
        text: `🚫 @${num} was removed for messaging during the *${_cfg.newMemberVeto.quietMins}-minute* new-member cooldown.\n_⚡ NovaSpark Member Veto_`,
        mentions: [sender],
      });
    } else {
      await sock.sendMessage(jid, {
        text: `⏳ @${num}, please wait *${remaining} more minute(s)* before chatting.\n_New members have a ${_cfg.newMemberVeto.quietMins}-minute cooldown._\n_⚡ NovaSpark Member Veto_`,
        mentions: [sender],
      });
    }
  } catch (e) { console.error('[AUTO-PROTECT] Veto action error:', e.message); }
  return true;
}

// ── Ghost Mode ────────────────────────────────────────────────────────────────
function isGhostMode()    { return _cfg.ghostMode.enabled; }

// ── Anti-Fake-WA ──────────────────────────────────────────────────────────────
// Fake/generated WA numbers often:
//  - Start with 1000xxxxxx  (test range)
//  - Have fewer than 7 digits
//  - Start with 00000 / 99999 patterns
//  - Are in the 15xxxxx range used by meta test accounts
const FAKE_PATTERNS = [/^1000/, /^0{4}/, /^9{4}/, /^15555/, /^\d{1,6}$/];

function isFakeNumber(jid) {
  if (!_cfg.antiFakeWA.enabled) return false;
  const num = jid.split('@')[0].split(':')[0].replace(/\D/g, '');
  return FAKE_PATTERNS.some(p => p.test(num));
}

async function checkAndKickFake(sock, jid, participantJid, groupMeta) {
  if (!_cfg.antiFakeWA.enabled) return false;
  if (!isFakeNumber(participantJid)) return false;

  const num = participantJid.split('@')[0].split(':')[0];
  console.log('[AUTO-PROTECT] Anti-Fake-WA: suspicious number', num, 'in', jid);

  try {
    await sock.groupParticipantsUpdate(jid, [participantJid], 'remove').catch(() => {});
    await sock.sendMessage(jid, {
      text: `🚫 *Fake/Bot number detected and removed.*\nNumber: +${num}\n_⚡ NovaSpark Anti-Fake-WA_`,
    });
  } catch (e) { console.error('[AUTO-PROTECT] Anti-Fake-WA kick error:', e.message); }
  return true;
}

// ── Auto-Warn-Kick ─────────────────────────────────────────────────────────────
/**
 * Pass the current warn count for a user. If it meets/exceeds the threshold, kick them.
 */
async function checkWarnKick(sock, jid, memberJid, warnCount) {
  if (!_cfg.autoWarnKick.enabled) return false;
  const max = _cfg.autoWarnKick.maxWarns || 3;
  if (warnCount < max) return false;

  const num = memberJid.split('@')[0].split(':')[0];
  console.log('[AUTO-PROTECT] Auto-Warn-Kick:', num, 'reached', warnCount, 'warnings in', jid);

  try {
    await sock.sendMessage(jid, {
      text: [
        `🚨 *Auto-Kick Triggered*`,
        ``,
        `@${num} has reached *${warnCount}/${max} warnings* and has been *removed* from the group.`,
        ``,
        `_⚡ NovaSpark Auto-Warn-Kick_`,
      ].join('\n'),
      mentions: [memberJid],
    });
    await sock.groupParticipantsUpdate(jid, [memberJid], 'remove').catch(() => {});
  } catch (e) { console.error('[AUTO-PROTECT] Auto-Warn-Kick error:', e.message); }
  return true;
}

// ── Status summary ─────────────────────────────────────────────────────────────
function statusText(prefix = '.') {
  const f  = _cfg;
  const on  = v => v ? '🟢 ON' : '🔴 OFF';
  return [
    `╔══════════════════════════════════╗`,
    `║  🛡️  A U T O   P R O T E C T    ║`,
    `╚══════════════════════════════════╝`,
    ``,
    `🚨 Anti-Raid        ${on(f.antiRaid.enabled)}   _${prefix}antiraid_`,
    `   ↳ ${f.antiRaid.joinLimit} joins/${f.antiRaid.joinWindow}s  action: ${f.antiRaid.action}`,
    ``,
    `🌊 Anti-Flood       ${on(f.antiFlood.enabled)}   _${prefix}antiflood_`,
    `   ↳ ${f.antiFlood.limit} msgs/${f.antiFlood.window}s  action: ${f.antiFlood.action}`,
    ``,
    `🗑️ Anti-Delete      ${on(f.antiDelete.enabled)}   _${prefix}antidelete_`,
    `   ↳ DM admins: ${f.antiDelete.dmAdmins ? 'yes' : 'no'}  group notice: ${f.antiDelete.notifyGroup ? 'yes' : 'no'}`,
    ``,
    `🌙 Night Mode       ${on(f.nightMode.enabled)}   _${prefix}nightmode_`,
    `   ↳ ${f.nightMode.startHour}:00 → ${f.nightMode.endHour}:00`,
    ``,
    `⏳ Member Veto      ${on(f.newMemberVeto.enabled)}   _${prefix}memberveto_`,
    `   ↳ ${f.newMemberVeto.quietMins}min cooldown  kick on vio: ${f.newMemberVeto.kickOnVio ? 'yes' : 'no'}`,
    ``,
    `👻 Ghost Mode       ${on(f.ghostMode.enabled)}   _${prefix}ghostmode_`,
    ``,
    `🤖 Anti-Fake-WA     ${on(f.antiFakeWA.enabled)}   _${prefix}antifake_`,
    ``,
    `⚠️ Auto-Warn-Kick   ${on(f.autoWarnKick.enabled)}   _${prefix}autowarnkick_`,
    `   ↳ kick at ${f.autoWarnKick.maxWarns} warnings`,
    ``,
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
    `_⚡ NovaSpark Mini · Auto-Protect_`,
  ].join('\n');
}

module.exports = {
  // Config access
  getAll, getFeature, setFeature, toggle,
  // Anti-Raid
  checkAntiRaid,
  // Anti-Flood
  checkAntiFlood,
  // Anti-Delete
  handleAntiDelete,
  // Night Mode
  startNightModeTicker, stopNightModeTicker,
  // New Member Veto
  vetoMember, checkVeto,
  // Ghost Mode
  isGhostMode,
  // Anti-Fake-WA
  isFakeNumber, checkAndKickFake,
  // Auto-Warn-Kick
  checkWarnKick,
  // Status display
  statusText,
};

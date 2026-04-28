/**
 * ⚡ NovaSpark Mini — WA Protection State Manager v2
 *
 * ALL protect settings are admin-panel-only.
 * No WhatsApp commands can change these — only /admin.
 *
 * Settings persisted to database/settings.json:
 *
 *  waProtect       — master lock: block ALL non-owner users
 *  silentMode      — bot receives but never replies to non-owners
 *  groupOnly       — bot only responds in groups, ignores DMs (non-owner)
 *  allowList       — whitelist of JIDs always allowed even when locked
 *  blockList       — blacklist of JIDs always blocked regardless
 *  rateLimit       — max messages per minute per user before soft-block
 *  scheduleEnabled — auto on/off by time window
 *  scheduleOnHour  — hour (0-23) to auto-enable protection
 *  scheduleOffHour — hour (0-23) to auto-disable protection
 *
 * By Dev-Ntando
 */
'use strict';

const fs   = require('fs');
const path = require('path');

const SETTINGS_FILE = path.join(__dirname, '..', 'database', 'settings.json');

// ── Defaults ──────────────────────────────────────────────────────────────────
const DEFAULTS = {
  waProtect:       false,
  silentMode:      false,
  groupOnly:       false,
  allowList:       [],   // e.g. ["263786831091@s.whatsapp.net"]
  blockList:       [],
  rateLimit:       0,    // 0 = disabled
  scheduleEnabled: false,
  scheduleOnHour:  22,   // 10 PM
  scheduleOffHour: 7,    // 7 AM
};

// ── Disk I/O ──────────────────────────────────────────────────────────────────
function _read() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return {};
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
  } catch { return {}; }
}

function _write(data) {
  const dir = path.dirname(SETTINGS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = SETTINGS_FILE + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, SETTINGS_FILE);
  } catch (e) { console.error('[WA-PROTECT]', e.message); }
}

// ── In-memory state ───────────────────────────────────────────────────────────
let _state = { ...DEFAULTS };

// Per-user rate tracking: Map<jid, { count, windowStart }>
const _rateMap = new Map();

// ── Init from disk ────────────────────────────────────────────────────────────
(function init() {
  const saved = _read();
  _state = { ...DEFAULTS, ...saved };
  // Ensure arrays are arrays (guard against corrupted JSON)
  if (!Array.isArray(_state.allowList)) _state.allowList = [];
  if (!Array.isArray(_state.blockList)) _state.blockList = [];
})();

// ── Persist helper ────────────────────────────────────────────────────────────
function _save() { _write({ ..._state }); }

// ── Schedule ticker (checked every minute) ────────────────────────────────────
setInterval(() => {
  if (!_state.scheduleEnabled) return;
  const hour = new Date().getHours();
  const on   = _state.scheduleOnHour;
  const off  = _state.scheduleOffHour;

  // Handle overnight ranges (e.g. on=22, off=7 means 22:00 → 07:00)
  let shouldProtect;
  if (on > off) {
    // overnight window
    shouldProtect = (hour >= on || hour < off);
  } else {
    // same-day window
    shouldProtect = (hour >= on && hour < off);
  }

  if (shouldProtect !== _state.waProtect) {
    _state.waProtect = shouldProtect;
    _save();
    console.log('[WA-PROTECT] Schedule: protection', shouldProtect ? 'ENABLED' : 'DISABLED');
  }
}, 60_000);

// ── Normalise JID ─────────────────────────────────────────────────────────────
function _norm(jid) {
  if (!jid) return '';
  // Accept bare numbers too
  if (!jid.includes('@')) jid = jid.replace(/\D/g, '') + '@s.whatsapp.net';
  return jid.toLowerCase().trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────────────────────────────────────

/** Return a deep copy of all current settings */
function getAll() { return { ..._state, allowList: [..._state.allowList], blockList: [..._state.blockList] }; }

/** Patch one or more settings at once and persist */
function set(patch) {
  Object.assign(_state, patch);
  _save();
}

// ── Master lock ───────────────────────────────────────────────────────────────
function isActive()  { return _state.waProtect; }
function enable()    { _state.waProtect = true;  _save(); }
function disable()   { _state.waProtect = false; _save(); }
function toggle()    { _state.waProtect = !_state.waProtect; _save(); return _state.waProtect; }

// ── Silent mode ───────────────────────────────────────────────────────────────
function isSilent()     { return _state.silentMode; }
function setSilent(v)   { _state.silentMode = !!v; _save(); }

// ── Group-only mode ───────────────────────────────────────────────────────────
function isGroupOnly()   { return _state.groupOnly; }
function setGroupOnly(v) { _state.groupOnly = !!v; _save(); }

// ── Allow / Block lists ───────────────────────────────────────────────────────
function getAllowList() { return [..._state.allowList]; }
function getBlockList() { return [..._state.blockList]; }

function addAllow(jid) {
  const n = _norm(jid);
  if (!_state.allowList.includes(n)) { _state.allowList.push(n); _save(); }
}
function removeAllow(jid) {
  const n = _norm(jid);
  _state.allowList = _state.allowList.filter(j => j !== n);
  _save();
}
function addBlock(jid) {
  const n = _norm(jid);
  if (!_state.blockList.includes(n)) { _state.blockList.push(n); _save(); }
}
function removeBlock(jid) {
  const n = _norm(jid);
  _state.blockList = _state.blockList.filter(j => j !== n);
  _save();
}

function isAllowed(jid) { return _state.allowList.includes(_norm(jid)); }
function isBlocked(jid) { return _state.blockList.includes(_norm(jid)); }

// ── Rate limiter ──────────────────────────────────────────────────────────────
/**
 * Returns true if this JID has exceeded the rate limit.
 * Resets counter every 60 s.
 */
function isRateLimited(jid) {
  if (!_state.rateLimit || _state.rateLimit <= 0) return false;
  const now = Date.now();
  let entry = _rateMap.get(jid) || { count: 0, windowStart: now };
  if (now - entry.windowStart > 60_000) entry = { count: 0, windowStart: now };
  entry.count++;
  _rateMap.set(jid, entry);
  return entry.count > _state.rateLimit;
}

// ── Schedule ──────────────────────────────────────────────────────────────────
function setSchedule(enabled, onHour, offHour) {
  _state.scheduleEnabled = !!enabled;
  if (onHour  !== undefined) _state.scheduleOnHour  = parseInt(onHour,  10);
  if (offHour !== undefined) _state.scheduleOffHour = parseInt(offHour, 10);
  _save();
}

/**
 * Master gate — call this in handler.js once per incoming message.
 * Returns an action string:
 *   'allow'       — let the message through normally
 *   'block'       — block silently (no reply)
 *   'lock'        — block and reply with locked message
 *   'silent'      — block silently (silent mode)
 *   'grouponly'   — block and reply with group-only message
 *   'ratelimit'   — block and reply with rate-limit message
 */
function gate(jid, senderJid, isOwnerFlag, isGroup) {
  const sender = _norm(senderJid);

  // Owner always passes
  if (isOwnerFlag) return 'allow';

  // Explicit block list — always block, no reply
  if (isBlocked(sender)) return 'block';

  // Allow list — bypass ALL other restrictions
  if (isAllowed(sender)) return 'allow';

  // Rate limit check (runs before other blocks so it can fire in open mode too)
  if (isRateLimited(sender)) return 'ratelimit';

  // Group-only mode — block DMs for non-owners
  if (_state.groupOnly && !isGroup) return 'grouponly';

  // Master lock
  if (_state.waProtect) {
    if (_state.silentMode) return 'silent';
    return 'lock';
  }

  // Silent mode without full lock — still reply-block
  if (_state.silentMode) return 'silent';

  return 'allow';
}

module.exports = {
  getAll, set,
  isActive, enable, disable, toggle,
  isSilent, setSilent,
  isGroupOnly, setGroupOnly,
  getAllowList, getBlockList,
  addAllow, removeAllow, addBlock, removeBlock,
  isAllowed, isBlocked,
  isRateLimited,
  setSchedule,
  gate,
};

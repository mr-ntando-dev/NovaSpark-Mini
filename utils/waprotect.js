/**
 * ⚡ NovaSpark Mini — WA Protection State Manager
 * Persists protect mode to disk so it survives restarts.
 * By Dev-Ntando
 */
'use strict';

const fs     = require('fs');
const path   = require('path');
const config = require('../config');

const SETTINGS_FILE = path.join(__dirname, '..', 'database', 'settings.json');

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

// ── In-memory state (source of truth during runtime) ─────────────────────────
let _active = false;

// Initialise from disk (or env var)
(function init() {
  const saved = _read();
  if (typeof saved.waProtect === 'boolean') {
    _active = saved.waProtect;
  } else {
    _active = config.waProtect === true;
  }
})();

// ── Public API ────────────────────────────────────────────────────────────────

/** Returns true when WA protection is currently on */
function isActive() { return _active; }

/** Enable WA protection */
function enable() {
  _active = true;
  const data = _read();
  data.waProtect = true;
  _write(data);
}

/** Disable WA protection */
function disable() {
  _active = false;
  const data = _read();
  data.waProtect = false;
  _write(data);
}

/** Toggle and return new state */
function toggle() {
  if (_active) { disable(); return false; }
  else { enable(); return true; }
}

module.exports = { isActive, enable, disable, toggle };

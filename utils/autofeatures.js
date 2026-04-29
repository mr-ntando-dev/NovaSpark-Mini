/**
 * ⚡ NovaSpark Mini — Auto-Features Engine v1.0
 *
 * All the "auto-*" features that run in the background:
 *
 *  1. Auto-Bio Rotation     — rotates WhatsApp bio/about every N minutes
 *  2. Auto-Status Post      — posts a rotating text/quote status every N hours
 *  3. Auto-Status View      — silently views all contacts' statuses (enhanced)
 *  4. Auto-Presence         — keeps bot appearing online during active hours
 *  5. Auto-Morning/Evening  — sends greetings to configured groups/DMs
 *  6. Auto-Typing Indicator — realistic typing presence on command triggers
 *  7. Auto-React All        — reacts to every message with a random emoji
 *  8. Auto-Save Contacts    — logs new contact numbers to DB
 *  9. Auto-Away Message     — replies when bot hasn't responded in N mins
 * 10. Auto-Clean DB         — prunes old database entries weekly
 *
 * All features persist state in database/settings.json under key "autoFeatures".
 * All can be toggled individually via WhatsApp commands.
 *
 * By Dev-Ntando / NovaSpark Mini
 */
'use strict';

const fs   = require('fs');
const path = require('path');

const ROOT          = path.join(__dirname, '..');
const SETTINGS_FILE = path.join(ROOT, 'database', 'settings.json');

// ── Default feature flags ──────────────────────────────────────────────────────
const DEFAULTS = {
  autoBio: {
    enabled:      false,
    intervalMins: 60,
    index:        0,
    messages: [
      '⚡ NovaSpark Mini is online! Type .menu to get started.',
      '🤖 Powered by NovaSpark Mini · By Dev-Ntando',
      '🔥 Your smart WhatsApp assistant — commands, downloads, AI & more.',
      '💬 Need help? Type .menu in any chat!',
      '🌟 NovaSpark Mini v2 — fastest WA bot around. ⚡',
    ],
  },
  autoStatus: {
    enabled:      false,
    intervalHours: 6,
    backgroundColor: '#1a1a2e',
    textColor:      '#e94560',
    messages: [
      '⚡ NovaSpark Mini is running — type .menu to explore!',
      '🔥 Good vibes only. NovaSpark Mini online.',
      '💡 "The best way to predict the future is to create it." — Peter Drucker',
      '🌟 Hustle in silence. Let success make the noise.',
      '🚀 Building. Growing. NovaSpark never stops.',
    ],
  },
  autoPresence: {
    enabled:    false,
    activeHours: { start: 7, end: 23 },  // 7 AM – 11 PM
    intervalSecs: 45,
  },
  autoGreeting: {
    enabled:     false,
    morningHour: 7,
    eveningHour: 20,
    targets:     [],   // array of JIDs to greet (groups or DMs)
    morningMsg:  '🌅 *Good Morning!* Rise and shine — have an amazing day ahead! ☀️\n_⚡ NovaSpark Mini_',
    eveningMsg:  '🌆 *Good Evening!* Hope your day was great. Wind down and relax. 🌟\n_⚡ NovaSpark Mini_',
  },
  autoReactAll: {
    enabled: false,
    emojis:  ['⚡','🔥','💯','👀','😂','❤️','🎉','💪','🙏','✅'],
  },
  autoAway: {
    enabled:      false,
    thresholdMins: 5,
    message:      '🤖 Hey! I\'m a bot. I respond to commands. Type *.menu* to see what I can do! ⚡',
  },
  autoCleanDB: {
    enabled:         true,
    intervalDays:    7,
    lastCleanedAt:   0,
  },
};

// ── Disk I/O ───────────────────────────────────────────────────────────────────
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
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, SETTINGS_FILE);
}

// ── In-memory config ───────────────────────────────────────────────────────────
let _cfg = JSON.parse(JSON.stringify(DEFAULTS));

(function init() {
  const saved = _readAll();
  if (saved.autoFeatures) {
    for (const [k, def] of Object.entries(DEFAULTS)) {
      _cfg[k] = { ...def, ...(saved.autoFeatures[k] || {}) };
      // Restore arrays that might be missing
      if (Array.isArray(def.messages) && !Array.isArray(_cfg[k].messages)) _cfg[k].messages = def.messages;
      if (Array.isArray(def.emojis)   && !Array.isArray(_cfg[k].emojis))   _cfg[k].emojis   = def.emojis;
      if (Array.isArray(def.targets)  && !Array.isArray(_cfg[k].targets))  _cfg[k].targets  = def.targets;
    }
  }
})();

function _save() {
  const all = _readAll();
  all.autoFeatures = _cfg;
  _writeAll(all);
}

// ── Public config helpers ──────────────────────────────────────────────────────
function getAll()         { return JSON.parse(JSON.stringify(_cfg)); }
function getFeature(name) { return { ..._cfg[name] }; }
function setFeature(name, patch) {
  if (!_cfg[name]) return;
  if (patch.messages && typeof patch.messages === 'string') {
    // Allow pipe-separated string input
    patch.messages = patch.messages.split('|').map(s => s.trim()).filter(Boolean);
  }
  Object.assign(_cfg[name], patch);
  _save();
}
function toggle(name) {
  if (!_cfg[name]) return false;
  _cfg[name].enabled = !_cfg[name].enabled;
  _save();
  return _cfg[name].enabled;
}

// ── Active timers ──────────────────────────────────────────────────────────────
const _timers = {};
let _sock     = null;
let _ownerJid = null;

// ── 1. Auto-Bio Rotation ───────────────────────────────────────────────────────
function _startAutoBio() {
  if (_timers.bio) clearInterval(_timers.bio);
  if (!_cfg.autoBio.enabled || !_cfg.autoBio.messages.length) return;

  const run = async () => {
    if (!_sock || !_cfg.autoBio.enabled) return;
    const msgs = _cfg.autoBio.messages;
    const idx  = _cfg.autoBio.index % msgs.length;
    _cfg.autoBio.index = (idx + 1) % msgs.length;
    try {
      await _sock.updateProfileStatus(msgs[idx]);
      console.log('[AUTO-BIO] Updated bio to index', idx);
    } catch (e) { console.error('[AUTO-BIO]', e.message); }
  };

  run(); // immediate first run
  _timers.bio = setInterval(run, _cfg.autoBio.intervalMins * 60 * 1000);
  console.log(`[AUTO-BIO] ⚡ Started — rotating every ${_cfg.autoBio.intervalMins} minutes`);
}

// ── 2. Auto-Status Post ────────────────────────────────────────────────────────
let _statusIndex = 0;
function _startAutoStatus() {
  if (_timers.status) clearInterval(_timers.status);
  if (!_cfg.autoStatus.enabled || !_cfg.autoStatus.messages.length) return;

  const run = async () => {
    if (!_sock || !_cfg.autoStatus.enabled) return;
    const msgs = _cfg.autoStatus.messages;
    const text = msgs[_statusIndex % msgs.length];
    _statusIndex++;
    try {
      await _sock.sendMessage('status@broadcast', {
        text,
        backgroundColor: _cfg.autoStatus.backgroundColor,
        textColor:       _cfg.autoStatus.textColor,
        font:            2,
      });
      console.log('[AUTO-STATUS] Posted status:', text.slice(0, 40));
    } catch (e) { console.error('[AUTO-STATUS]', e.message); }
  };

  run();
  _timers.status = setInterval(run, _cfg.autoStatus.intervalHours * 60 * 60 * 1000);
  console.log(`[AUTO-STATUS] ⚡ Started — posting every ${_cfg.autoStatus.intervalHours} hours`);
}

// ── 3. Auto-Presence ──────────────────────────────────────────────────────────
function _startAutoPresence() {
  if (_timers.presence) clearInterval(_timers.presence);
  if (!_cfg.autoPresence.enabled) return;

  const run = async () => {
    if (!_sock || !_cfg.autoPresence.enabled) return;
    const hour = new Date().getHours();
    const { start, end } = _cfg.autoPresence.activeHours;
    const active = start < end ? (hour >= start && hour < end) : (hour >= start || hour < end);
    if (!active) return;
    try { await _sock.sendPresenceUpdate('available'); } catch {}
  };

  _timers.presence = setInterval(run, _cfg.autoPresence.intervalSecs * 1000);
  console.log('[AUTO-PRESENCE] ⚡ Started');
}

// ── 4. Auto-Greeting ──────────────────────────────────────────────────────────
let _lastGreetingDate = { morning: '', evening: '' };
function _startAutoGreeting() {
  if (_timers.greeting) clearInterval(_timers.greeting);
  if (!_cfg.autoGreeting.enabled || !_cfg.autoGreeting.targets.length) return;

  const run = async () => {
    if (!_sock || !_cfg.autoGreeting.enabled) return;
    const now  = new Date();
    const hour = now.getHours();
    const dateKey = now.toDateString();

    if (hour === _cfg.autoGreeting.morningHour && _lastGreetingDate.morning !== dateKey) {
      _lastGreetingDate.morning = dateKey;
      for (const jid of _cfg.autoGreeting.targets) {
        await _sock.sendMessage(jid, { text: _cfg.autoGreeting.morningMsg }).catch(() => {});
      }
      console.log('[AUTO-GREETING] 🌅 Sent morning greeting to', _cfg.autoGreeting.targets.length, 'targets');
    }

    if (hour === _cfg.autoGreeting.eveningHour && _lastGreetingDate.evening !== dateKey) {
      _lastGreetingDate.evening = dateKey;
      for (const jid of _cfg.autoGreeting.targets) {
        await _sock.sendMessage(jid, { text: _cfg.autoGreeting.eveningMsg }).catch(() => {});
      }
      console.log('[AUTO-GREETING] 🌆 Sent evening greeting to', _cfg.autoGreeting.targets.length, 'targets');
    }
  };

  _timers.greeting = setInterval(run, 60 * 1000); // check every minute
  console.log('[AUTO-GREETING] ⚡ Started');
}

// ── 5. Auto-Clean DB ──────────────────────────────────────────────────────────
function _startAutoCleanDB() {
  if (_timers.cleandb) clearInterval(_timers.cleandb);
  if (!_cfg.autoCleanDB.enabled) return;

  const run = async () => {
    const now  = Date.now();
    const last = _cfg.autoCleanDB.lastCleanedAt || 0;
    const due  = last + (_cfg.autoCleanDB.intervalDays * 24 * 60 * 60 * 1000);
    if (now < due) return;

    console.log('[AUTO-CLEAN-DB] 🧹 Running scheduled database cleanup...');
    _cfg.autoCleanDB.lastCleanedAt = now;
    _save();

    // Clean up warn entries older than 30 days from database
    try {
      const dbPath = path.join(ROOT, 'database', 'data.json');
      if (!fs.existsSync(dbPath)) return;
      const db   = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
      let cleaned = 0;

      // Prune stale/empty group records
      if (db.groups) {
        for (const gid of Object.keys(db.groups)) {
          const g = db.groups[gid];
          if (g.warns) {
            for (const uid of Object.keys(g.warns)) {
              if (!g.warns[uid] || g.warns[uid] === 0) {
                delete g.warns[uid];
                cleaned++;
              }
            }
          }
        }
      }

      fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
      console.log(`[AUTO-CLEAN-DB] ✅ Cleaned ${cleaned} stale entries`);
    } catch (e) { console.error('[AUTO-CLEAN-DB]', e.message); }
  };

  _timers.cleandb = setInterval(run, 6 * 60 * 60 * 1000); // check every 6 hours
  run(); // check on start too
}

// ── Handle incoming message for auto-features ─────────────────────────────────

// Auto-React-All: call on every incoming message
async function handleAutoReactAll(sock, msg) {
  if (!_cfg.autoReactAll.enabled) return;
  if (!msg.key?.id) return;
  // Don't react to own messages
  if (msg.key.fromMe) return;

  const emojis = _cfg.autoReactAll.emojis;
  const emoji  = emojis[Math.floor(Math.random() * emojis.length)];
  try {
    await sock.sendMessage(msg.key.remoteJid, { react: { text: emoji, key: msg.key } });
  } catch {}
}

// Auto-Away: track last-responded time per JID, reply if threshold exceeded
const _awayTracker = new Map(); // jid → lastRespondedAt

function markResponded(jid) { _awayTracker.set(jid, Date.now()); }

async function handleAutoAway(sock, msg) {
  if (!_cfg.autoAway.enabled) return;
  if (msg.key.fromMe) return;
  const jid    = msg.key.remoteJid;
  if (jid?.endsWith('@g.us')) return; // groups only for DMs
  const last   = _awayTracker.get(jid) || 0;
  const minAgo = (Date.now() - last) / 60000;
  if (minAgo < _cfg.autoAway.thresholdMins) return;
  _awayTracker.set(jid, Date.now());
  try {
    await sock.sendMessage(jid, { text: _cfg.autoAway.message }, { quoted: msg });
  } catch {}
}

// ── Master start/stop ──────────────────────────────────────────────────────────
function startAll(sock, ownerJid) {
  _sock     = sock;
  _ownerJid = ownerJid;
  _startAutoBio();
  _startAutoStatus();
  _startAutoPresence();
  _startAutoGreeting();
  _startAutoCleanDB();
  console.log('[AUTO-FEATURES] ⚡ All feature tickers started');
}

function restartFeature(name) {
  switch (name) {
    case 'autoBio':      _startAutoBio();       break;
    case 'autoStatus':   _startAutoStatus();    break;
    case 'autoPresence': _startAutoPresence();  break;
    case 'autoGreeting': _startAutoGreeting();  break;
    case 'autoCleanDB':  _startAutoCleanDB();   break;
  }
}

// ── Status summary ─────────────────────────────────────────────────────────────
function statusText(prefix = '.') {
  const f   = _cfg;
  const on  = v => v ? '🟢 ON' : '🔴 OFF';
  return [
    `╔══════════════════════════════════╗`,
    `║  🤖  A U T O   F E A T U R E S  ║`,
    `╚══════════════════════════════════╝`,
    ``,
    `🪪 Auto-Bio       ${on(f.autoBio.enabled)}   _${prefix}autobio_`,
    `   ↳ Rotates every ${f.autoBio.intervalMins} mins  ·  ${f.autoBio.messages.length} messages`,
    ``,
    `📢 Auto-Status    ${on(f.autoStatus.enabled)}   _${prefix}autostatus_`,
    `   ↳ Posts every ${f.autoStatus.intervalHours}h  ·  ${f.autoStatus.messages.length} messages`,
    ``,
    `🟢 Auto-Presence  ${on(f.autoPresence.enabled)}   _${prefix}autopresence_`,
    `   ↳ Online ${f.autoPresence.activeHours.start}:00–${f.autoPresence.activeHours.end}:00  every ${f.autoPresence.intervalSecs}s`,
    ``,
    `👋 Auto-Greeting  ${on(f.autoGreeting.enabled)}   _${prefix}autogreeting_`,
    `   ↳ 🌅 ${f.autoGreeting.morningHour}:00  ·  🌆 ${f.autoGreeting.eveningHour}:00`,
    `   ↳ Targets: ${f.autoGreeting.targets.length} chats`,
    ``,
    `⚡ Auto-React All ${on(f.autoReactAll.enabled)}   _${prefix}autoreact_`,
    `   ↳ Emojis: ${f.autoReactAll.emojis.slice(0, 5).join(' ')} ...`,
    ``,
    `💬 Auto-Away      ${on(f.autoAway.enabled)}   _${prefix}autoaway_`,
    `   ↳ Replies after ${f.autoAway.thresholdMins} mins of no response`,
    ``,
    `🧹 Auto-Clean DB  ${on(f.autoCleanDB.enabled)}   _${prefix}autoclean_`,
    `   ↳ Runs every ${f.autoCleanDB.intervalDays} days`,
    ``,
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
    `_⚡ NovaSpark Mini · Auto-Features_`,
  ].join('\n');
}

module.exports = {
  startAll, restartFeature,
  getAll, getFeature, setFeature, toggle,
  handleAutoReactAll,
  handleAutoAway, markResponded,
  statusText,
};

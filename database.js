/**
 * ⚡ NovaSpark Mini v2.0.0 — Lightweight JSON Database
 * Flat-file storage with atomic writes.
 * Tracks: group settings, user data, premium users, daily download limits.
 * By Dev-Ntando
 */
'use strict';

const fs   = require('fs');
const path = require('path');

const DB_PATH  = path.join(__dirname, 'database');
const GRP_FILE = path.join(DB_PATH, 'groups.json');
const USR_FILE = path.join(DB_PATH, 'users.json');
const PRM_FILE = path.join(DB_PATH, 'premium.json');
const DL_FILE  = path.join(DB_PATH, 'downloads.json');

if (!fs.existsSync(DB_PATH)) fs.mkdirSync(DB_PATH, { recursive: true });

const _init = (f, d = {}) => { if (!fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(d, null, 2)); };
[GRP_FILE, USR_FILE, PRM_FILE, DL_FILE].forEach(f => _init(f));

const read  = (f)    => { try { return JSON.parse(fs.readFileSync(f, 'utf-8')); } catch { return {}; } };
const write = (f, d) => {
  const tmp = f + '.tmp';
  try { fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, f); }
  catch (e) { console.error('[DB]', e.message); try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {} }
};

// ── Group settings ─────────────────────────────────────────────────────────────
const defaultGroupSettings = () => ({
  antilink:   false,
  antiword:   false,
  welcome:    true,
  goodbye:    true,
  welcomeMsg: null,
  rules:      null,
  badwords:   [],
  warns:      {},
});

const getGroup = (gid) => {
  const db = read(GRP_FILE);
  if (!db[gid]) { db[gid] = defaultGroupSettings(); write(GRP_FILE, db); }
  const merged = { ...defaultGroupSettings(), ...db[gid] };
  if (JSON.stringify(merged) !== JSON.stringify(db[gid])) { db[gid] = merged; write(GRP_FILE, db); }
  return db[gid];
};
const setGroup = (gid, data) => {
  const db = read(GRP_FILE);
  db[gid]  = { ...getGroup(gid), ...data };
  write(GRP_FILE, db);
};

// ── User data ──────────────────────────────────────────────────────────────────
const getUser = (jid) => { const db = read(USR_FILE); return db[jid] || {}; };
const setUser = (jid, data) => {
  const db = read(USR_FILE);
  db[jid]  = { ...getUser(jid), ...data };
  write(USR_FILE, db);
};

// ── Premium users ──────────────────────────────────────────────────────────────
const getPremium = () => read(PRM_FILE);

const isPremium = (jid) => {
  const db  = getPremium();
  const num = normalizeJid(jid);
  const entry = db[num];
  if (!entry) return false;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    delete db[num]; write(PRM_FILE, db); return false;
  }
  return true;
};

const addPremium = (jid, plan, months, addedBy) => {
  plan    = plan    || 'basic';
  months  = months  || 1;
  addedBy = addedBy || 'owner';
  const db  = getPremium();
  const num = normalizeJid(jid);
  const now = Date.now();
  db[num] = {
    addedAt:   now,
    expiresAt: now + months * 30 * 24 * 60 * 60 * 1000,
    plan,
    addedBy,
  };
  write(PRM_FILE, db);
};

const removePremium = (jid) => {
  const db  = getPremium();
  const num = normalizeJid(jid);
  delete db[num];
  write(PRM_FILE, db);
};

const listPremium = () => {
  const db  = getPremium();
  const now = Date.now();
  return Object.entries(db)
    .filter(([, v]) => !v.expiresAt || v.expiresAt > now)
    .map(([jid, v]) => ({ jid, ...v }));
};

// ── Daily download limits ──────────────────────────────────────────────────────
const todayKey = () => new Date().toISOString().slice(0, 10);

const getDlCount = (jid, cmd) => {
  const db  = read(DL_FILE);
  const key = todayKey() + ':' + normalizeJid(jid) + ':' + cmd;
  return db[key] || 0;
};

const incDlCount = (jid, cmd) => {
  const db  = read(DL_FILE);
  const key = todayKey() + ':' + normalizeJid(jid) + ':' + cmd;
  db[key]   = (db[key] || 0) + 1;
  const today = todayKey();
  for (const k of Object.keys(db)) {
    if (!k.startsWith(today)) delete db[k];
  }
  write(DL_FILE, db);
  return db[key];
};

// ── Helpers ────────────────────────────────────────────────────────────────────
function normalizeJid(jid) {
  const raw = String(jid).split(':')[0].split('@')[0].replace(/\D/g, '');
  return raw + '@s.whatsapp.net';
}

// ── Group setting helpers (used by setwelcome, rules, warn, etc.) ─────────────
const getGroupSetting = (gid, key) => getGroup(gid)[key];

const setGroupSetting = (gid, key, value) => {
  const db  = read(GRP_FILE);
  if (!db[gid]) db[gid] = defaultGroupSettings();
  db[gid][key] = value;
  write(GRP_FILE, db);
};

// ── Warn helpers ──────────────────────────────────────────────────────────────
const getWarnCount = (gid, jid) => {
  const grp = getGroup(gid);
  const num = normalizeJid(jid);
  return (grp.warns || {})[num] || 0;
};

const addWarn = (gid, jid) => {
  const db  = read(GRP_FILE);
  if (!db[gid]) db[gid] = defaultGroupSettings();
  if (!db[gid].warns) db[gid].warns = {};
  const num = normalizeJid(jid);
  db[gid].warns[num] = (db[gid].warns[num] || 0) + 1;
  write(GRP_FILE, db);
  return db[gid].warns[num];
};

const resetWarns = (gid, jid) => {
  const db  = read(GRP_FILE);
  if (!db[gid]) return;
  if (!db[gid].warns) db[gid].warns = {};
  const num = normalizeJid(jid);
  delete db[gid].warns[num];
  write(GRP_FILE, db);
};

module.exports = {
  getGroup, setGroup,
  getGroupSetting, setGroupSetting,
  getUser,  setUser,
  isPremium, addPremium, removePremium, listPremium, getPremium,
  getDlCount, incDlCount,
  getWarnCount, addWarn, resetWarns,
  normalizeJid,
};

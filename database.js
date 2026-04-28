/**
 * ⚡ NovaSpark Mini — Lightweight JSON Database
 * Flat-file storage with atomic writes.
 * By Dev-Ntando
 */
'use strict';

const fs   = require('fs');
const path = require('path');

const DB_PATH  = path.join(__dirname, 'database');
const GRP_FILE = path.join(DB_PATH, 'groups.json');
const USR_FILE = path.join(DB_PATH, 'users.json');

if (!fs.existsSync(DB_PATH)) fs.mkdirSync(DB_PATH, { recursive: true });

const _init = (f, d = {}) => { if (!fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(d, null, 2)); };
[GRP_FILE, USR_FILE].forEach(f => _init(f));

const read  = (f)    => { try { return JSON.parse(fs.readFileSync(f, 'utf-8')); } catch { return {}; } };
const write = (f, d) => {
  const tmp = f + '.tmp';
  try { fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, f); }
  catch (e) { console.error('[DB]', e.message); try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {} }
};

// ── Group settings ────────────────────────────────────────────────────────────
const defaultGroupSettings = () => ({
  antilink: false,
  welcome:  true,
  goodbye:  true,
  antiword: false,
  badwords: [],
});

const getGroup = (gid) => {
  const db = read(GRP_FILE);
  if (!db[gid]) { db[gid] = defaultGroupSettings(); write(GRP_FILE, db); }
  return db[gid];
};
const setGroup = (gid, data) => {
  const db = read(GRP_FILE);
  db[gid]  = { ...getGroup(gid), ...data };
  write(GRP_FILE, db);
};

// ── User data ─────────────────────────────────────────────────────────────────
const getUser = (jid) => { const db = read(USR_FILE); return db[jid] || {}; };
const setUser = (jid, data) => {
  const db = read(USR_FILE);
  db[jid]  = { ...getUser(jid), ...data };
  write(USR_FILE, db);
};

module.exports = { getGroup, setGroup, getUser, setUser };

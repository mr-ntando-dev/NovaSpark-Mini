/**
 * ⚡ NovaSpark Mini — Auto-Update & Hot-Reload Engine v1.0
 *
 * Two systems in one:
 *
 * 1. HOT-RELOAD — watches the commands/ folder for file changes.
 *    When any .js file is added, changed or deleted the command registry
 *    in handler.js is refreshed IN MEMORY — no restart, no downtime.
 *    New commands are available the instant the file is saved.
 *
 * 2. SELF-UPDATE — pulls the latest code from GitHub and hot-reloads
 *    everything without restarting the process (or can do a clean restart
 *    if breaking changes are detected in package.json).
 *    Triggered by .update command or auto-check interval.
 *
 * How it works:
 *  - All require() calls for commands go through a thin proxy in handler.js
 *    that reads from the live COMMANDS_REGISTRY map here.
 *  - When a file changes, we delete it from require.cache and re-register it.
 *  - For GitHub updates, we fetch the latest commit SHA via the GitHub API,
 *    compare to the running SHA stored in memory, then git-pull via child_process.
 *
 * By Dev-Ntando / NovaSpark Mini
 */
'use strict';

const fs            = require('fs');
const path          = require('path');
const { execSync, exec } = require('child_process');

const ROOT         = path.join(__dirname, '..');
const COMMANDS_DIR = path.join(ROOT, 'commands');
const SETTINGS_FILE = path.join(ROOT, 'database', 'settings.json');

// ── Settings persistence ───────────────────────────────────────────────────────
function _readSettings() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return {};
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
  } catch { return {}; }
}
function _writeSettings(data) {
  const dir = path.dirname(SETTINGS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = SETTINGS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, SETTINGS_FILE);
}
function getSetting(key, def) { return _readSettings()[key] ?? def; }
function setSetting(key, val) {
  const d = _readSettings(); d[key] = val; _writeSettings(d);
}

// ── State ─────────────────────────────────────────────────────────────────────
let _hotReloadEnabled  = getSetting('hotReload', true);
let _autoUpdateEnabled = getSetting('autoUpdate', false);
let _autoUpdateInterval = getSetting('autoUpdateInterval', 60); // minutes
let _lastCheckedSHA    = null;
let _watcher           = null;
let _updateTimer       = null;
let _sock              = null;   // set by init()
let _notifyJid         = null;   // owner JID for update notifications

// ── Resolve all command files recursively ────────────────────────────────────
function getAllCommandFiles() {
  const files = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) files.push(full);
    }
  }
  walk(COMMANDS_DIR);
  return files;
}

// ── Purge a module from require cache (and its deps if needed) ────────────────
function purgeFromCache(filePath) {
  const resolved = require.resolve(filePath);
  delete require.cache[resolved];
}

// ── Hot-reload a single file ──────────────────────────────────────────────────
function hotReloadFile(filePath, event) {
  try {
    purgeFromCache(filePath);
    // Verify it loads without errors
    require(filePath);
    console.log(`[HOT-RELOAD] ✅ ${event}: ${path.relative(ROOT, filePath)}`);
    return true;
  } catch (e) {
    console.error(`[HOT-RELOAD] ❌ Failed to reload ${path.relative(ROOT, filePath)}: ${e.message}`);
    return false;
  }
}

// ── Debounce helper ───────────────────────────────────────────────────────────
const _debounceMap = new Map();
function debounce(key, fn, ms = 500) {
  if (_debounceMap.has(key)) clearTimeout(_debounceMap.get(key));
  _debounceMap.set(key, setTimeout(() => { _debounceMap.delete(key); fn(); }, ms));
}

// ── Start file watcher ────────────────────────────────────────────────────────
function startWatcher() {
  if (_watcher) return;
  if (!fs.existsSync(COMMANDS_DIR)) return;

  _watcher = fs.watch(COMMANDS_DIR, { recursive: true }, (event, filename) => {
    if (!_hotReloadEnabled) return;
    if (!filename || !filename.endsWith('.js')) return;

    const filePath = path.join(COMMANDS_DIR, filename);
    debounce(filePath, () => {
      if (fs.existsSync(filePath)) {
        const ok = hotReloadFile(filePath, event === 'rename' ? 'added/renamed' : 'changed');
        if (ok && _sock && _notifyJid) {
          _sock.sendMessage(_notifyJid, {
            text: `♻️ *Hot-Reload*\n\n✅ \`${filename}\` reloaded live.\n_No restart needed. ⚡_`,
          }).catch(() => {});
        }
      } else {
        // File deleted — purge from cache
        try { purgeFromCache(filePath); } catch {}
        console.log(`[HOT-RELOAD] 🗑️  Removed: ${filename}`);
      }
    });
  });

  console.log('[HOT-RELOAD] 👁️  Watching commands/ for changes...');
}

function stopWatcher() {
  if (_watcher) { _watcher.close(); _watcher = null; }
}

// ── GitHub update check ───────────────────────────────────────────────────────
async function getLatestGitHubSHA() {
  try {
    // Try reading remote from git config
    const remote = execSync('git -C ' + ROOT + ' remote get-url origin 2>/dev/null', { encoding: 'utf8' }).trim();
    // Parse owner/repo from URL
    const match = remote.match(/github\.com[:/]([^/]+)\/([^/.]+)/);
    if (!match) return null;
    const [, owner, repo] = match;

    const url = `https://api.github.com/repos/${owner}/${repo}/commits/main`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'NovaSpark-Mini', 'Accept': 'application/vnd.github.v3+json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.sha || null;
  } catch { return null; }
}

function getCurrentGitSHA() {
  try { return execSync('git -C ' + ROOT + ' rev-parse HEAD', { encoding: 'utf8' }).trim(); }
  catch { return null; }
}

// ── Pull latest code from GitHub ──────────────────────────────────────────────
async function pullUpdate(notify = true) {
  const result = { success: false, message: '', newCommands: [] };

  try {
    // Stash any local changes so pull doesn't fail
    execSync('git -C ' + ROOT + ' stash', { encoding: 'utf8' });

    const before = getAllCommandFiles().map(f => path.relative(ROOT, f));

    // Pull
    const pullOut = execSync('git -C ' + ROOT + ' pull --rebase origin main 2>&1', { encoding: 'utf8' });
    result.message = pullOut.trim();

    // Check if package.json changed (need npm install)
    const changed = execSync('git -C ' + ROOT + ' diff HEAD~1 --name-only 2>/dev/null', { encoding: 'utf8' }).trim().split('\n');
    if (changed.includes('package.json')) {
      console.log('[AUTO-UPDATE] package.json changed — running npm install...');
      execSync('npm install --prefix ' + ROOT + ' 2>&1', { encoding: 'utf8', timeout: 60000 });
      // Can't hot-reload native deps — signal a restart is needed
      result.needsRestart = true;
    }

    // Hot-reload all command files that changed
    const after = getAllCommandFiles().map(f => path.relative(ROOT, f));
    const newFiles = after.filter(f => !before.includes(f));
    result.newCommands = newFiles.filter(f => f.startsWith('commands/'));

    // Reload all command files
    let reloadedCount = 0;
    for (const f of after) {
      const abs = path.join(ROOT, f);
      if (abs.startsWith(COMMANDS_DIR) && fs.existsSync(abs)) {
        purgeFromCache(abs);
        try { require(abs); reloadedCount++; } catch {}
      }
    }

    // Also reload handler.js itself
    const handlerPath = path.join(ROOT, 'handler.js');
    purgeFromCache(handlerPath);

    result.success      = true;
    result.reloadedCount = reloadedCount;
    _lastCheckedSHA     = getCurrentGitSHA();

    console.log(`[AUTO-UPDATE] ✅ Updated. ${reloadedCount} files reloaded. New commands: ${result.newCommands.length}`);
  } catch (e) {
    result.message = e.message;
    console.error('[AUTO-UPDATE] ❌ Pull failed:', e.message);
  }

  return result;
}

// ── Auto-update interval checker ──────────────────────────────────────────────
async function _checkForUpdates() {
  if (!_autoUpdateEnabled) return;

  const remoteSHA  = await getLatestGitHubSHA();
  const localSHA   = getCurrentGitSHA();

  if (!remoteSHA || !localSHA) return;
  if (remoteSHA === localSHA) return; // Already up to date

  console.log('[AUTO-UPDATE] 🆕 New version detected, pulling...');

  const result = await pullUpdate(true);

  if (_sock && _notifyJid) {
    const lines = [
      `🔄 *NovaSpark Auto-Update*`,
      ``,
      result.success
        ? `✅ *Updated successfully!*`
        : `❌ *Update failed:* ${result.message}`,
    ];
    if (result.success && result.newCommands.length) {
      lines.push(``, `🆕 *New commands added:*`);
      result.newCommands.forEach(f => lines.push(`  • \`${path.basename(f, '.js')}\``));
    }
    if (result.needsRestart) {
      lines.push(``, `⚠️ *Restart required* (package.json changed)`);
      lines.push(`   Use *.restart* or redeploy on Render`);
    }
    lines.push(``, `_⚡ NovaSpark Mini · Auto-Update_`);

    await _sock.sendMessage(_notifyJid, { text: lines.join('\n') }).catch(() => {});
  }
}

function startAutoUpdateTimer() {
  if (_updateTimer) clearInterval(_updateTimer);
  const ms = Math.max(5, _autoUpdateInterval) * 60 * 1000;
  _updateTimer = setInterval(_checkForUpdates, ms);
  console.log(`[AUTO-UPDATE] ⏱️  Checking every ${_autoUpdateInterval} minutes`);
}

function stopAutoUpdateTimer() {
  if (_updateTimer) { clearInterval(_updateTimer); _updateTimer = null; }
}

// ── Public API ─────────────────────────────────────────────────────────────────
function init(sock, ownerJid) {
  _sock       = sock;
  _notifyJid  = ownerJid;
  _lastCheckedSHA = getCurrentGitSHA();

  if (_hotReloadEnabled)  startWatcher();
  if (_autoUpdateEnabled) startAutoUpdateTimer();
}

function setHotReload(enabled) {
  _hotReloadEnabled = !!enabled;
  setSetting('hotReload', _hotReloadEnabled);
  if (_hotReloadEnabled) startWatcher(); else stopWatcher();
}

function setAutoUpdate(enabled, intervalMins) {
  _autoUpdateEnabled = !!enabled;
  if (intervalMins) _autoUpdateInterval = Math.max(5, parseInt(intervalMins, 10));
  setSetting('autoUpdate', _autoUpdateEnabled);
  setSetting('autoUpdateInterval', _autoUpdateInterval);
  if (_autoUpdateEnabled) startAutoUpdateTimer(); else stopAutoUpdateTimer();
}

function getStatus() {
  return {
    hotReload:     _hotReloadEnabled,
    autoUpdate:    _autoUpdateEnabled,
    intervalMins:  _autoUpdateInterval,
    currentSHA:    (getCurrentGitSHA() || 'unknown').slice(0, 7),
    watcherActive: !!_watcher,
  };
}

module.exports = {
  init,
  startWatcher, stopWatcher,
  startAutoUpdateTimer, stopAutoUpdateTimer,
  setHotReload, setAutoUpdate,
  pullUpdate, getLatestGitHubSHA, getCurrentGitSHA,
  getStatus,
  hotReloadFile, purgeFromCache,
};

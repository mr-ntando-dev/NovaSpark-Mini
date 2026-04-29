/**
 * ⚡ NovaSpark Mini — Auto-Update & Hot-Reload Command (Owner only)
 *
 * Commands:
 *   .update              — check for updates + pull if available
 *   .update force        — force pull regardless of SHA match
 *   .update check        — just check if update is available (no pull)
 *   .update status       — show hot-reload & auto-update status
 *   .hotreload on/off    — enable/disable hot-reload watcher
 *   .autoupdate on/off [intervalMins]  — enable/disable auto-update checker
 *
 * By Dev-Ntando / NovaSpark Mini
 */
'use strict';

const config    = require('../../config');
const updater   = require('../../utils/autoupdate');

module.exports = async (sock, msg, args, ctx) => {
  const jid = msg.key.remoteJid;
  const P   = config.prefix;
  const cmd = (ctx?.cmd || '').toLowerCase();

  if (!ctx.isOwner) {
    return sock.sendMessage(jid, { text: `❌ *Owner only command.*` }, { quoted: msg });
  }

  // ── .hotreload on/off ──────────────────────────────────────────────────────
  if (cmd === 'hotreload') {
    const val = (args[0] || '').toLowerCase();
    if (val === 'on' || val === 'enable') {
      updater.setHotReload(true);
      return sock.sendMessage(jid, {
        text: `♻️ *Hot-Reload* is now *ON*.\n\nAny command file you save/add will reload *instantly* — no restart needed.\n_⚡ NovaSpark Mini_`,
      }, { quoted: msg });
    }
    if (val === 'off' || val === 'disable') {
      updater.setHotReload(false);
      return sock.sendMessage(jid, {
        text: `♻️ *Hot-Reload* is now *OFF*.\n_⚡ NovaSpark Mini_`,
      }, { quoted: msg });
    }
    // Show status
    const st = updater.getStatus();
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  ♻️  H O T - R E L O A D        ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `📊 *Status:* ${st.hotReload ? '🟢 ON' : '🔴 OFF'}`,
        `👁️  *Watcher:* ${st.watcherActive ? 'Active' : 'Inactive'}`,
        ``,
        `📌 *What it does:*`,
        `When you add or edit any command file,`,
        `the bot reloads it *live in memory*.`,
        `No restart. No downtime. Zero friction.`,
        ``,
        `📌 *Usage:*`,
        `  ${P}hotreload on   — enable`,
        `  ${P}hotreload off  — disable`,
        ``,
        `_⚡ NovaSpark Mini · Hot-Reload_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── .autoupdate on/off ─────────────────────────────────────────────────────
  if (cmd === 'autoupdate') {
    const val  = (args[0] || '').toLowerCase();
    const mins = args[1] ? parseInt(args[1], 10) : undefined;

    if (val === 'on' || val === 'enable') {
      updater.setAutoUpdate(true, mins);
      const st = updater.getStatus();
      return sock.sendMessage(jid, {
        text: [
          `🔄 *Auto-Update* is now *ON*!`,
          ``,
          `⏱️  Checking every *${st.intervalMins} minutes*.`,
          `📦 Current version: \`${st.currentSHA}\``,
          ``,
          `When a new commit is detected on GitHub, the bot`,
          `pulls it and hot-reloads all commands *automatically*.`,
          `You'll be notified here.`,
          ``,
          `_⚡ NovaSpark Mini · Auto-Update_`,
        ].join('\n'),
      }, { quoted: msg });
    }
    if (val === 'off' || val === 'disable') {
      updater.setAutoUpdate(false);
      return sock.sendMessage(jid, {
        text: `🔄 *Auto-Update* is now *OFF*.\n_⚡ NovaSpark Mini_`,
      }, { quoted: msg });
    }
    // Show status
    const st = updater.getStatus();
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🔄  A U T O - U P D A T E      ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `📊 *Status:* ${st.autoUpdate ? '🟢 ON' : '🔴 OFF'}`,
        `⏱️  *Check interval:* every ${st.intervalMins} mins`,
        `📦 *Current SHA:* \`${st.currentSHA}\``,
        ``,
        `📌 *Usage:*`,
        `  ${P}autoupdate on [intervalMins]`,
        `  ${P}autoupdate off`,
        ``,
        `_⚡ NovaSpark Mini · Auto-Update_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── .update check ─────────────────────────────────────────────────────────
  if (args[0]?.toLowerCase() === 'check') {
    await sock.sendMessage(jid, { text: `🔍 *Checking for updates...*` }, { quoted: msg });

    const remoteSHA = await updater.getLatestGitHubSHA();
    const localSHA  = updater.getCurrentGitSHA();

    if (!remoteSHA) {
      return sock.sendMessage(jid, {
        text: `❌ *Couldn't reach GitHub.*\nCheck your internet connection or repo URL.\n_⚡ NovaSpark Mini_`,
      }, { quoted: msg });
    }

    const upToDate = remoteSHA === localSHA;
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🔍  U P D A T E   C H E C K    ║`,
        `╚══════════════════════════════════╝`,
        ``,
        upToDate
          ? `✅ *Already up to date!*`
          : `🆕 *Update available!*`,
        ``,
        `📦 *Local:*  \`${(localSHA  || 'unknown').slice(0, 7)}\``,
        `🌐 *Remote:* \`${remoteSHA.slice(0, 7)}\``,
        ``,
        upToDate
          ? `_Nothing to pull. You're running the latest version._`
          : `Run *${P}update* to pull the latest changes.`,
        ``,
        `_⚡ NovaSpark Mini · Update Check_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── .update status ─────────────────────────────────────────────────────────
  if (args[0]?.toLowerCase() === 'status') {
    const st = updater.getStatus();
    return sock.sendMessage(jid, {
      text: [
        `╔══════════════════════════════════╗`,
        `║  🔄  U P D A T E   S T A T U S  ║`,
        `╚══════════════════════════════════╝`,
        ``,
        `♻️  *Hot-Reload:*   ${st.hotReload  ? '🟢 ON' : '🔴 OFF'}`,
        `🔄 *Auto-Update:*  ${st.autoUpdate ? '🟢 ON' : '🔴 OFF'}`,
        `⏱️  *Interval:*     every ${st.intervalMins} mins`,
        `👁️  *Watcher:*      ${st.watcherActive ? 'Active' : 'Inactive'}`,
        `📦 *Current SHA:*  \`${st.currentSHA}\``,
        ``,
        `📌 *Commands:*`,
        `  ${P}update            — pull latest`,
        `  ${P}update check      — check without pulling`,
        `  ${P}hotreload on/off`,
        `  ${P}autoupdate on/off [mins]`,
        ``,
        `_⚡ NovaSpark Mini · Update Engine_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  // ── .update [force] — pull latest ─────────────────────────────────────────
  const force = args[0]?.toLowerCase() === 'force';

  await sock.sendMessage(jid, {
    text: `🔄 *Pulling latest update from GitHub...*\n_Please wait..._`,
  }, { quoted: msg });

  if (!force) {
    const remoteSHA = await updater.getLatestGitHubSHA();
    const localSHA  = updater.getCurrentGitSHA();
    if (remoteSHA && remoteSHA === localSHA) {
      return sock.sendMessage(jid, {
        text: `✅ *Already up to date!*\n📦 SHA: \`${localSHA.slice(0, 7)}\`\n\n_Use *${P}update force* to force re-pull._`,
      }, { quoted: msg });
    }
  }

  const result = await updater.pullUpdate(false);

  const lines = [
    `╔══════════════════════════════════╗`,
    `║  🔄  U P D A T E   R E S U L T  ║`,
    `╚══════════════════════════════════╝`,
    ``,
    result.success
      ? `✅ *Update successful!*`
      : `❌ *Update failed.*`,
    ``,
  ];

  if (result.success) {
    lines.push(`📦 *SHA:* \`${updater.getCurrentGitSHA()?.slice(0, 7) || '?'}\``);
    lines.push(`♻️  *Files reloaded:* ${result.reloadedCount}`);
    if (result.newCommands?.length) {
      lines.push(``, `🆕 *New commands:*`);
      result.newCommands.forEach(f => {
        const name = require('path').basename(f, '.js');
        lines.push(`  • \`${config.prefix}${name}\``);
      });
    }
    if (result.needsRestart) {
      lines.push(``, `⚠️ *Restart recommended* (package.json changed)`);
      lines.push(`   Use *${config.prefix}restart* or redeploy`);
    }
  } else {
    lines.push(`_${result.message?.slice(0, 200)}_`);
  }

  lines.push(``, `_⚡ NovaSpark Mini · Auto-Update_`);

  return sock.sendMessage(jid, { text: lines.join('\n') }, { quoted: msg });
};

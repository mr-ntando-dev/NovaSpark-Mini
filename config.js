/**
 * ⚡ NovaSpark Mini — Configuration
 * Edit these values before deploying, OR set them as environment variables.
 * ENV vars always take priority over hardcoded values.
 * By Dev-Ntando
 */
'use strict';

module.exports = {
  // ── Owner ─────────────────────────────────────────────────────────────────
  // Your WhatsApp number(s) with country code, NO +, NO spaces
  ownerNumber: (process.env.OWNER_NUMBER || '263786831091').split(',').map(n => n.trim()),
  ownerName:   process.env.OWNER_NAME   || 'Dev-Ntando',

  // ── Bot ───────────────────────────────────────────────────────────────────
  botName:     process.env.BOT_NAME    || 'NovaSpark Mini',
  botVersion:  '1.0.0',
  prefix:      process.env.PREFIX      || '.',
  timezone:    process.env.TZ          || 'Africa/Harare',

  // ── Session ───────────────────────────────────────────────────────────────
  // SESSION_ID is the base64-encoded creds string (NovaSpark!...).
  // Generate it at /pair after deployment.
  sessionDir:  process.env.SESSION_DIR  || './session',
  sessionID:   process.env.SESSION_ID   || '',

  // ── Web / Pairing server ──────────────────────────────────────────────────
  port:        parseInt(process.env.PORT || '3000', 10),

  // ── Auto-features (toggle on/off) ─────────────────────────────────────────
  autoRead:    process.env.AUTO_READ    !== 'false',   // mark messages as read
  autoTyping:  process.env.AUTO_TYPING  !== 'false',   // show typing indicator

  autoReplyKeywords: [
    { keyword: 'hi bot',       reply: '👋 Hey! I am NovaSpark Mini. Type .menu for commands.' },
    { keyword: 'hello bot',    reply: '⚡ Hello! How can NovaSpark Mini assist you today?' },
    { keyword: 'good morning', reply: '🌅 Good Morning! Have a blessed day.' },
    { keyword: 'amen',         reply: '🙏 *Amen!* May God bless you.' },
  ],
};

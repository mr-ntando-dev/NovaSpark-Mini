/**
 * ⚡ NovaSpark Mini v2.0.0 — Configuration
 * Edit values here OR set them as environment variables.
 * ENV vars always take priority over hardcoded values.
 * By Dev-Ntando
 */
'use strict';

module.exports = {
  // ── Owner ──────────────────────────────────────────────────────────────────
  ownerNumber: (process.env.OWNER_NUMBER || '263786831091').split(',').map(n => n.trim()),
  ownerName:   process.env.OWNER_NAME   || 'Dev-Ntando',

  // ── Bot ────────────────────────────────────────────────────────────────────
  botName:    process.env.BOT_NAME    || 'NovaSpark Mini',
  botVersion: '3.0.0',
  prefix:     process.env.PREFIX      || '.',
  timezone:   process.env.TZ          || 'Africa/Harare',

  // ── Session ────────────────────────────────────────────────────────────────
  sessionDir: process.env.SESSION_DIR  || './session',
  sessionID:  process.env.SESSION_ID   || '',

  // ── Web / Pairing server ───────────────────────────────────────────────────
  port: parseInt(process.env.PORT || '3000', 10),

  // ── Menu image ────────────────────────────────────────────────────────────
  // Set MENU_IMAGE_URL to a hosted image URL, or place assets/menu_image.jpg in the repo
  menuImageUrl: process.env.MENU_IMAGE_URL || '',

  // ── Auto-features ─────────────────────────────────────────────────────────
  autoRead:       process.env.AUTO_READ        !== 'false',
  autoTyping:     process.env.AUTO_TYPING      !== 'false',
  autoReact:      process.env.AUTO_REACT       !== 'false',
  autoStatusView: process.env.AUTO_STATUS_VIEW !== 'false',
  antiSpam:       process.env.ANTI_SPAM        !== 'false',

  antiSpamLimit:  parseInt(process.env.ANTI_SPAM_LIMIT  || '8',  10),
  antiSpamWindow: parseInt(process.env.ANTI_SPAM_WINDOW || '10', 10),

  maxWarnings: parseInt(process.env.MAX_WARNINGS || '3', 10),

  // ── Premium pricing (shown in buy message) ─────────────────────────────────
  premiumPlans: [
    { name: 'Basic',    price: '$2/month',  perks: ['20 song/video downloads/day', 'TikTok 20/day', 'Priority support'] },
    { name: 'Pro',      price: '$5/month',  perks: ['Unlimited downloads', 'All Basic perks', 'VIP badge in menu'] },
  ],

  // ── Admin Panel ───────────────────────────────────────────────────────────
  adminUsername: process.env.ADMIN_USERNAME || 'devntando',
  adminPassword: process.env.ADMIN_PASSWORD || 'ntando',
  adminSecret:   process.env.ADMIN_SECRET   || 'novaspark-admin-secret-2025',

  // ── WA Protection (runtime toggle — also persisted in database/settings.json)
  // Set WAPROTECT=true env var to enable protection on startup.
  waProtect: process.env.WAPROTECT === 'true',

  // ── Download limits (per day) ─────────────────────────────────────────────
  limits: {
    free:    { play: 3,  video: 2,  tiktok: 3  },
    premium: { play: 20, video: 15, tiktok: 20 },
  },

  // ── Keyword auto-replies ───────────────────────────────────────────────────
  autoReplyKeywords: [
    { keyword: 'hi bot',          reply: '👋 *Hey there!* NovaSpark Mini at your service.\nType *.menu* to see what I can do ⚡' },
    { keyword: 'hello bot',       reply: '⚡ *Hello!* How can NovaSpark Mini assist you today?\nType *.menu* for commands.' },
    { keyword: 'hey bot',         reply: '👋 *Hey!* You called? Type *.menu* to get started.' },
    { keyword: 'good morning',    reply: '🌅 *Good Morning!* Rise and shine — have an amazing day ahead! ☀️' },
    { keyword: 'good afternoon',  reply: '☀️ *Good Afternoon!* Hope your day is going great! 💪' },
    { keyword: 'good evening',    reply: '🌆 *Good Evening!* Time to wind down and relax. 🌟' },
    { keyword: 'good night',      reply: '🌙 *Good Night!* Rest well and sleep tight. 💤' },
    { keyword: 'amen',            reply: '🙏 *Amen!* May God bless you abundantly. 🕊️' },
    { keyword: 'god bless',       reply: '🙏 *God bless you too!* Have a wonderful day. 🌟' },
    { keyword: 'who made you',    reply: '👑 I was crafted by *Dev-Ntando* — powered by ⚡ NovaSpark Mini.' },
    { keyword: 'who created you', reply: '👑 *Dev-Ntando* built me! I am NovaSpark Mini v2.0.0 ⚡' },
    { keyword: 'what can you do', reply: '⚡ I can do a lot! Type *.menu* to see all my commands.' },
    { keyword: 'are you a bot',   reply: '🤖 Yes! I am *NovaSpark Mini* — your intelligent WhatsApp bot. ⚡' },
    { keyword: 'nice bot',        reply: '😊 *Thank you!* I appreciate the love. ⚡' },
    { keyword: 'good bot',        reply: '🤖 Aww, thank you! Type *.menu* to explore more. ⚡' },
    { keyword: 'love you bot',    reply: "💙 I appreciate you too! Now type *.menu* and let's get to work. ⚡" },
    { keyword: 'buy premium',     reply: '💎 *Want Premium?*\nType *.buyprem* to see all plans and pricing!' },
    { keyword: 'premium',         reply: '💎 Type *.buyprem* to see what Premium unlocks and how to get it!' },
  ],
};

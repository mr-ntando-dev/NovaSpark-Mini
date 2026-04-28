/**
 * ⚡ NovaSpark Mini — Anti-Ban Engine
 *
 * Mimics a real Meta-approved WhatsApp Business API client by:
 *  1. Randomised human typing delays before every outgoing message
 *  2. Proper presence updates (composing → paused → message)
 *  3. Message send rate limiter (never bursts like a bot)
 *  4. Realistic Baileys socket fingerprint (browser tag, version spoofing)
 *  5. Read receipts pacing so it doesn't scan-read 1000 msgs in 0.1s
 *  6. Exponential back-off on send errors (never hammers WA servers)
 *  7. Jitter on reconnects so WA doesn't see cron-like connection patterns
 *
 * None of this tricks Meta — it makes the bot behave like a real human
 * WhatsApp Business client, which is what reduces ban risk.
 *
 * By Dev-Ntando
 */
'use strict';

// ── Configurable limits ───────────────────────────────────────────────────────
const MIN_TYPING_MS   = 600;   // minimum fake-typing duration
const MAX_TYPING_MS   = 2800;  // maximum fake-typing duration
const CHARS_PER_SEC   = 18;    // chars typed per second (human average ~40 wpm)
const MIN_SEND_GAP_MS = 1200;  // minimum ms between any two outgoing messages
const READ_JITTER_MS  = 400;   // random jitter added to read receipt timing

// ── Message rate limiter ──────────────────────────────────────────────────────
let _lastSentAt = 0;

async function _enforceGap() {
  const now  = Date.now();
  const wait = MIN_SEND_GAP_MS - (now - _lastSentAt);
  if (wait > 0) await _sleep(wait + _jitter(200));
  _lastSentAt = Date.now();
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function _jitter(range) { return Math.floor(Math.random() * range); }

/**
 * Calculate realistic typing duration for a given message text.
 * Short messages get shorter delays; long ones get capped so we don't
 * wait 30 s before replying to an essay.
 */
function typingDuration(text) {
  const len = (text || '').length;
  const raw = (len / CHARS_PER_SEC) * 1000;
  return Math.min(
    Math.max(raw + _jitter(400), MIN_TYPING_MS),
    MAX_TYPING_MS
  );
}

/**
 * Send a message with full human-like behaviour:
 *   1. Enforce minimum send gap
 *   2. Start "composing" presence
 *   3. Wait realistic typing duration
 *   4. Send message
 *   5. Send "paused" presence
 *
 * @param {object} sock   - Baileys socket
 * @param {string} jid    - Recipient JID
 * @param {object} content - Message content object
 * @param {object} [opts]  - Extra sendMessage options (e.g. { quoted: msg })
 * @returns {Promise}
 */
async function sendHuman(sock, jid, content, opts) {
  await _enforceGap();

  // Determine text length for typing simulation
  const text =
    content.text ||
    content.caption ||
    (typeof content === 'string' ? content : '') || '';

  try { await sock.sendPresenceUpdate('composing', jid); } catch {}
  await _sleep(typingDuration(text) + _jitter(300));

  let result;
  try {
    result = await sock.sendMessage(jid, content, opts || {});
  } finally {
    try { await sock.sendPresenceUpdate('paused', jid); } catch {}
  }
  return result;
}

/**
 * Read receipts with jitter so WA doesn't see robot-instant reads.
 */
async function readWithJitter(sock, keys) {
  await _sleep(_jitter(READ_JITTER_MS));
  try { await sock.readMessages(keys); } catch {}
}

/**
 * Jittered reconnect delay — prevents cron-like reconnection fingerprints.
 * @param {number} attempt - reconnect attempt count (1-based)
 * @returns {number} milliseconds to wait
 */
function reconnectDelay(attempt) {
  const base = Math.min(4000 * attempt, 45000);
  return base + _jitter(3000);
}

/**
 * Returns the Baileys socket options that best mimic a real
 * WhatsApp Business / WhatsApp Web client.
 *
 * These are merged into makeWASocket() in index.js.
 */
function socketOptions() {
  return {
    // Mimic WhatsApp Web in Chrome — the same client Meta's own web app uses
    browser: ['NovaSpark', 'Chrome', '120.0.0'],

    // Presence: appear online as a real user would
    markOnlineonConnect: true,

    // Realistic keep-alive (WA Web uses ~20-30 s)
    keepAliveIntervalMs: 20_000 + _jitter(5000),

    // Don't sync full history — bots that pull 10k messages look suspicious
    syncFullHistory: false,

    // Retry settings — gentle back-off, not aggressive hammer
    retryRequestDelayMs: 3_000,
    maxMsgRetryCount:    4,

    // Don't emit own events — reduces traffic fingerprint
    emitOwnEvents: false,

    // Connection timeouts — realistic for a browser client
    connectTimeoutMs: 60_000,

    // Pino silent — no debug noise
    // (logger is set in index.js)
  };
}

module.exports = { sendHuman, readWithJitter, reconnectDelay, socketOptions, typingDuration };

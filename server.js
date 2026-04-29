/**
 * ⚡ NovaSpark Mini — Web Server + Pairing UI
 *
 * Endpoints:
 *   GET  /           → Landing page
 *   GET  /pair       → Pairing UI (enter phone → get 8-digit code)
 *   POST /api/pair   → { phone } → { code }   (talks to live bot socket)
 *   GET  /api/status → Bot runtime JSON
 *   GET  /health     → Render keep-alive
 *
 * How pairing works WITHOUT any SESSION_ID env var:
 *   1. POST /api/pair  {phone}
 *   2. server.js sets botState.pairRequest = { phone, resolve, reject }
 *   3. index.js detects pairRequest on the next connection.update tick,
 *      calls sock.requestPairingCode(phone), resolves with the code.
 *   4. User enters 8-digit code in WhatsApp.
 *   5. Baileys fires creds.update → saveCreds writes creds.json.
 *   6. connection.update fires "open" → bot is live. No restart. No copy-paste.
 *
 * By Dev-Ntando
 */
'use strict';

const express        = require('express');
const path           = require('path');
const session        = require('express-session');
const cookieParser   = require('cookie-parser');
const config         = require('./config');
const waProtect      = require('./utils/waprotect');

const app   = express();
const START = Date.now();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
  secret:            config.adminSecret,
  resave:            false,
  saveUninitialized: false,
  cookie:            { maxAge: 4 * 60 * 60 * 1000 }, // 4-hour session
}));
app.use(express.static(path.join(__dirname, 'public')));

// ── Admin auth middleware ─────────────────────────────────────────────────────
function requireAdmin(req, res, next) {
  if (req.session && req.session.adminLoggedIn) return next();
  return res.redirect('/admin/login?next=' + encodeURIComponent(req.originalUrl));
}

// ── Health (Render keep-alive) ────────────────────────────────────────────────
app.get('/health', (_, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// ── Bot status (multi-user public snapshot) ───────────────────────────────────
app.get('/api/status', (_, res) => {
  const sm = require('./sessionManager');
  res.json({
    bot:      config.botName,
    version:  config.botVersion,
    uptime:   Math.floor(process.uptime()),
    started:  new Date(START).toISOString(),
    sessions: sm.getPublicSnapshot(),
  });
});

// ── POST /api/pair — create / resume a session for this phone number ──────────
app.post('/api/pair', async (req, res) => {
  const phone = String(req.body.phone || '').replace(/\D/g, '');
  if (!phone || phone.length < 7)
    return res.status(400).json({ error: 'Please enter a valid phone number (country code + number, no +).' });

  const sm   = require('./sessionManager');
  let   inst = sm.getBot(phone);

  // If already connected for this number, nothing to do
  if (inst && inst.connected)
    return res.status(409).json({ error: 'This number is already connected and running!' });

  // Start (or resume) a session for this phone
  if (!inst || inst.destroyed) {
    inst = await sm.startBotForPhone(phone);
  }

  // Wait up to 40 s for the socket to reach 'connecting' state.
  // On free-tier hosts (Render, Railway) the WA WebSocket handshake can take
  // 15-25 s. We only unblock once socketReady is true (set on 'connecting' or
  // 'open' — never on 'close'), so we know the socket is actually alive.
  if (!inst.socketReady) {
    const deadline = Date.now() + 40000;
    await new Promise(resolve => {
      const tick = setInterval(() => {
        if (inst.socketReady || inst.connected || Date.now() > deadline) { clearInterval(tick); resolve(); }
      }, 400);
    });
  }

  if (!inst.socket || (!inst.socketReady && !inst.connected))
    return res.status(503).json({ error: 'WhatsApp connection timed out. The server may be slow — please wait 10 seconds and try again.' });

  // If the session is already connected (e.g. creds exist and auto-reconnected)
  if (inst.connected)
    return res.status(409).json({ error: 'This number is already connected and running!' });

  if (inst.pairRequest)
    return res.status(429).json({ error: 'A pairing request is already in progress for this number. Please wait.' });

  try {
    const code = await new Promise((resolve, reject) => {
      inst.pairRequest = { phone, resolve, reject };
      // Safety timeout: slightly longer than the watcher's own deadline (35 s ready + 28 s pair)
      setTimeout(() => {
        if (inst.pairRequest) {
          inst.pairRequest = null;
          reject(new Error('Pairing code request timed out. Please try again.'));
        }
      }, 65000);
    });
    if (!code) throw new Error('Empty code returned — socket may already be registered.');
    res.json({ code });
  } catch (e) {
    if (inst.pairRequest) inst.pairRequest = null;
    const msg = e.message || '';
    if (msg.includes('registered') || msg.includes('already') || msg.includes('state')) {
      return res.status(409).json({ error: 'Session already linked. If you want to re-pair, ask an admin to delete this session.' });
    }
    if (msg.toLowerCase().includes('connection') || msg.toLowerCase().includes('closed') || msg.toLowerCase().includes('timeout')) {
      return res.status(503).json({ error: 'WhatsApp dropped the connection before the pairing code could be generated. Please wait a few seconds and try again.' });
    }
    res.status(500).json({ error: 'Failed to generate pairing code: ' + msg });
  }
});

// ── POST /api/pair/reset — DISABLED for regular users in multi-user mode ──────
// Only admins may delete sessions via DELETE /admin/api/session/:phone
app.post('/api/pair/reset', (req, res) => {
  res.status(403).json({ error: 'Session deletion is restricted to admins only. Contact the server admin to remove your session.' });
});

// ── GET /api/pair/connected?phone=<digits> ────────────────────────────────────
// Polls whether a specific phone's bot session is connected.
// Falls back to checking any connected bot when no phone is provided.
app.get('/api/pair/connected', (req, res) => {
  const sm    = require('./sessionManager');
  const phone = String(req.query.phone || '').replace(/\D/g, '');
  if (phone) {
    const inst = sm.getBot(phone);
    return res.json({ connected: !!(inst && inst.connected), number: inst ? inst.number : null });
  }
  // Legacy: return first connected bot if any
  const all = sm.getAllBots();
  const connected = all.find(b => b.connected);
  res.json({ connected: !!connected, number: connected ? connected.number : null });
});

// ── GET /api/qr?phone=<digits> — per-phone QR as base64 PNG data URL ──────────
app.get('/api/qr', async (req, res) => {
  const sm    = require('./sessionManager');
  const phone = String(req.query.phone || '').replace(/\D/g, '');

  if (!phone || phone.length < 7)
    return res.status(400).json({ error: 'Phone number required. Include country code, no +.' });

  let inst = sm.getBot(phone);

  // If already fully connected, nothing to scan
  if (inst && inst.connected) return res.json({ connected: true, qr: null });

  // Auto-start a session if one doesn't exist yet
  if (!inst || inst.destroyed) {
    inst = await sm.startBotForPhone(phone);
  }

  // Wait up to 55 s for socket to initialise and QR to appear.
  // Baileys connectTimeoutMs is 60 s — on Render/Railway free tier the WA
  // WebSocket handshake can take 15-30 s.
  if (!inst.qr && !inst.connected) {
    const deadline = Date.now() + 55000;
    await new Promise(resolve => {
      const tick = setInterval(() => {
        if (inst.qr || inst.connected || Date.now() > deadline) { clearInterval(tick); resolve(); }
      }, 400);
    });
  }

  if (inst.connected) return res.json({ connected: true, qr: null });

  // If still no QR, tell the client to keep polling
  if (!inst.qr) return res.json({ qr: null, connected: false, waiting: true, retryAfter: 5 });

  // Discard QRs that are older than 18 s — WhatsApp expires them at ~20 s.
  // Tell the client to keep polling; Baileys will fire a fresh QR via connection.update.
  const qrAge = inst.qrAt ? (Date.now() - inst.qrAt) : 0;
  if (qrAge > 18000) {
    return res.json({ qr: null, connected: false, waiting: true, retryAfter: 3 });
  }

  try {
    const QRCode  = require('qrcode');
    const dataUrl = await QRCode.toDataURL(inst.qr, { width: 300, margin: 2, color: { dark: '#000000', light: '#ffffff' } });
    // Include qrAt so the frontend can auto-refresh before the code expires
    res.json({ qr: dataUrl, connected: false, qrAt: inst.qrAt, qrExpiresIn: Math.max(0, 20000 - qrAge) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Landing page ───────────────────────────────────────────────────────────────
app.get('/', (_, res) => res.send(landingHTML()));

// ── Pairing page ───────────────────────────────────────────────────────────────
app.get('/pair', (_, res) => res.send(pairingHTML()));

// ─────────────────────────────────────────────────────────────────────────────
// HTML
// ─────────────────────────────────────────────────────────────────────────────
function landingHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>⚡ NovaSpark Mini — Multi-User Server</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',system-ui,sans-serif;background:#0d0d0d;color:#e0e0e0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px}
    .card{background:#161616;border:1px solid #2a2a2a;border-radius:16px;padding:38px 36px;max-width:600px;width:100%;text-align:center;box-shadow:0 8px 40px rgba(0,0,0,.5)}
    h1{font-size:2rem;background:linear-gradient(135deg,#f0c040,#f08020);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:6px}
    .sub{color:#777;margin-bottom:24px;font-size:.92rem}
    .badge{display:inline-flex;align-items:center;gap:6px;background:#1a1a1a;border:1px solid #2a2a2a;border-radius:20px;padding:6px 16px;font-size:.8rem;color:#888;margin-bottom:26px}
    /* Server stats bar */
    .stats-bar{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-bottom:26px}
    .stat{background:#111;border:1px solid #222;border-radius:10px;padding:10px 18px;min-width:100px}
    .stat-val{font-size:1.4rem;font-weight:700;color:#f0c040}
    .stat-lbl{font-size:.73rem;color:#555;margin-top:2px}
    /* Session list */
    .sessions-box{background:#111;border:1px solid #1e1e1e;border-radius:10px;padding:14px;margin-bottom:22px;text-align:left;max-height:220px;overflow-y:auto}
    .sessions-title{font-size:.8rem;color:#666;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid #1e1e1e}
    .session-row{display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid #141414}
    .session-row:last-child{border-bottom:none}
    .session-num{font-size:.88rem;color:#ccc;font-family:monospace}
    .session-badge{font-size:.75rem;padding:3px 9px;border-radius:12px;font-weight:600}
    .session-badge.on{background:#0a2a0a;color:#4caf50;border:1px solid #1a4a1a}
    .session-badge.off{background:#1a0808;color:#f44336;border:1px solid #3a1010}
    .session-up{font-size:.73rem;color:#555}
    .empty-msg{color:#444;font-size:.82rem;text-align:center;padding:14px 0}
    /* CTA */
    .btn{display:inline-block;padding:13px 34px;background:linear-gradient(135deg,#f0c040,#f08020);color:#000;font-weight:700;border-radius:8px;text-decoration:none;font-size:1rem;transition:opacity .2s}
    .btn:hover{opacity:.82}
    .links{margin-top:18px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
    .link{color:#777;text-decoration:none;font-size:.8rem;border:1px solid #2a2a2a;padding:5px 13px;border-radius:20px;transition:all .2s}
    .link:hover{border-color:#f0c040;color:#f0c040}
    footer{margin-top:22px;color:#444;font-size:.73rem}
  </style>
</head>
<body>
<div class="card">
  <h1>⚡ NovaSpark Mini</h1>
  <p class="sub">Multi-User WhatsApp Bot Server · By Dev-Ntando</p>
  <div class="badge">🌐 Multi-User Mode · v${config.botVersion}</div>

  <div class="stats-bar">
    <div class="stat"><div class="stat-val" id="totalCount">…</div><div class="stat-lbl">Total Bots</div></div>
    <div class="stat"><div class="stat-val" id="onlineCount">…</div><div class="stat-lbl">Online</div></div>
    <div class="stat"><div class="stat-val" id="serverUp">…</div><div class="stat-lbl">Server Uptime</div></div>
  </div>

  <div class="sessions-box">
    <div class="sessions-title">📱 Running Bot Sessions (phone numbers masked for privacy)</div>
    <div id="sessionsList"><div class="empty-msg">Loading…</div></div>
  </div>

  <a href="/pair" class="btn">🔗 Add Your Bot (Pair)</a>
  <div class="links">
    <a href="/api/status" class="link">📊 API</a>
    <a href="/health"     class="link">🏥 Health</a>
    <a href="/admin"      class="link">🔐 Admin</a>
  </div>
  <footer>NovaSpark Mini v${config.botVersion} · github.com/dev-modder/NovaSpark-Mini</footer>
</div>

<script>
function fmtUp(s) {
  const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sec=s%60;
  return (h?h+'h ':'')+(m?m+'m ':'')+sec+'s';
}

async function refreshStatus() {
  try {
    const d = await (await fetch('/api/status')).json();
    const sessions = d.sessions || [];
    document.getElementById('totalCount').textContent  = sessions.length;
    document.getElementById('onlineCount').textContent = sessions.filter(s=>s.connected).length;
    document.getElementById('serverUp').textContent    = fmtUp(d.uptime||0);
    const list = document.getElementById('sessionsList');
    if (sessions.length === 0) {
      list.innerHTML = '<div class="empty-msg">No bots connected yet — be the first! 🚀</div>';
    } else {
      list.innerHTML = sessions.map(s => \`
        <div class="session-row">
          <span class="session-num">\${s.maskedPhone}</span>
          <span class="session-badge \${s.connected?'on':'off'}">\${s.connected?'🟢 Online':'🔴 Offline'}</span>
          <span class="session-up">⏱ \${fmtUp(s.uptime||0)}</span>
        </div>\`).join('');
    }
  } catch(e) {
    document.getElementById('sessionsList').innerHTML = '<div class="empty-msg">Could not reach server.</div>';
  }
}
refreshStatus();
setInterval(refreshStatus, 6000);
</script>
</body>
</html>`;
}

function pairingHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>⚡ Pair — NovaSpark Mini</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',system-ui,sans-serif;background:#0d0d0d;color:#e0e0e0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
    .card{background:#161616;border:1px solid #2a2a2a;border-radius:16px;padding:36px;max-width:580px;width:100%;box-shadow:0 8px 40px rgba(0,0,0,.5)}
    h1{font-size:1.6rem;background:linear-gradient(135deg,#f0c040,#f08020);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:6px}
    .sub{color:#666;font-size:.87rem;margin-bottom:22px}
    /* Tabs */
    .tabs{display:flex;gap:0;margin-bottom:24px;border:1px solid #2a2a2a;border-radius:8px;overflow:hidden}
    .tab{flex:1;padding:11px;text-align:center;cursor:pointer;font-size:.88rem;font-weight:600;background:#111;color:#666;border:none;transition:all .2s}
    .tab.active{background:linear-gradient(135deg,#f0c040,#f08020);color:#000}
    .tab-panel{display:none}.tab-panel.active{display:block}
    /* Inputs */
    label{display:block;margin-bottom:6px;font-size:.87rem;color:#aaa}
    input{width:100%;padding:13px 14px;background:#111;border:1px solid #2a2a2a;border-radius:8px;color:#fff;font-size:1rem;outline:none;transition:border-color .2s}
    input:focus{border-color:#f0c040}
    .hint{font-size:.76rem;color:#555;margin-top:4px;margin-bottom:18px}
    /* Buttons */
    .btn{width:100%;padding:13px;background:linear-gradient(135deg,#f0c040,#f08020);color:#000;font-weight:700;border:none;border-radius:8px;font-size:1rem;cursor:pointer;transition:opacity .2s;margin-top:4px}
    .btn:hover{opacity:.84}.btn:disabled{opacity:.45;cursor:not-allowed}
    /* Result/QR boxes */
    #result,#qr-area{margin-top:20px}
    .box{background:#111;border:1px solid #2a2a2a;border-radius:10px;padding:18px;margin-bottom:14px}
    .box-title{font-weight:700;color:#f0c040;margin-bottom:8px;font-size:.92rem}
    .code{font-family:monospace;font-size:2.2rem;letter-spacing:.35em;text-align:center;color:#fff;background:#1a1a1a;border:2px solid #f0c040;border-radius:8px;padding:14px 10px;margin:10px 0;user-select:all;cursor:pointer;transition:border-color .2s}
    .code:hover{border-color:#f08020}
    .code-hint{text-align:center;color:#666;font-size:.76rem;margin-bottom:2px}
    .steps{list-style:none;counter-reset:s;padding:0}
    .steps li{counter-increment:s;padding:7px 0 7px 34px;position:relative;color:#bbb;font-size:.86rem;border-bottom:1px solid #1e1e1e}
    .steps li:last-child{border-bottom:none}
    .steps li::before{content:counter(s);position:absolute;left:0;top:7px;width:22px;height:22px;background:#f0c04015;border:1px solid #f0c040;border-radius:50%;text-align:center;line-height:20px;font-size:.74rem;color:#f0c040;font-weight:700}
    /* QR */
    .qr-wrap{text-align:center;padding:16px 0}
    .qr-wrap img{width:240px;height:240px;border-radius:12px;border:3px solid #f0c040;background:#fff;padding:6px}
    .qr-status{text-align:center;color:#888;font-size:.83rem;margin-top:10px}
    .qr-expire{text-align:center;color:#555;font-size:.76rem;margin-top:4px}
    /* Success/Error */
    .success{background:#0a1f0a;border:1px solid #2a4a2a;border-radius:10px;padding:20px;text-align:center}
    .success-icon{font-size:2.5rem;margin-bottom:8px}
    .success h2{color:#4caf50;margin-bottom:6px}
    .success p{color:#888;font-size:.88rem}
    .error-box{background:#1a0606;border:1px solid #4a1a1a;border-radius:8px;padding:13px;color:#ff7070;font-size:.86rem;margin-top:14px}
    /* Spinner */
    .spinner{display:inline-block;width:18px;height:18px;border:2px solid #333;border-top-color:#f0c040;border-radius:50%;animation:spin .7s linear infinite;vertical-align:middle;margin-right:8px}
    .waiting{display:flex;align-items:center;gap:10px;color:#888;font-size:.88rem;padding:14px 0}
    @keyframes spin{to{transform:rotate(360deg)}}
    a.back{display:inline-block;margin-top:18px;color:#666;text-decoration:none;font-size:.83rem}
    a.back:hover{color:#f0c040}
    .refresh-btn{background:none;border:1px solid #2a2a2a;color:#888;padding:7px 16px;border-radius:6px;cursor:pointer;font-size:.82rem;margin-top:10px;transition:all .2s}
    .refresh-btn:hover{border-color:#f0c040;color:#f0c040}
  </style>
</head>
<body>
<div class="card">
  <h1>🔗 Pair Your WhatsApp</h1>
  <p class="sub">Choose a method to link your phone to the bot.</p>

  <div class="tabs">
    <button class="tab active" onclick="switchTab('code')">📱 Pairing Code</button>
    <button class="tab" onclick="switchTab('qr')">📷 QR Code</button>
  </div>

  <!-- ── Pairing Code Tab ─────────────────────────────────────────────────── -->
  <div class="tab-panel active" id="tab-code">
    <label for="phone">Phone number <span style="color:#555">(with country code, no +)</span></label>
    <input id="phone" type="tel" placeholder="e.g. 263786831091" autocomplete="off" inputmode="numeric"/>
    <p class="hint">🇿🇼 263786831091 · 🇿🇦 27821234567 · 🇺🇸 16505551234 · 🇬🇧 447911123456</p>
    <button class="btn" id="pairBtn" onclick="startPairing()">⚡ Get Pairing Code</button>
    <div id="result"></div>
    <div style="margin-top:18px;padding-top:14px;border-top:1px solid #1e1e1e">
      <p style="color:#444;font-size:.76rem">⚠️ Already paired this number? It will reconnect automatically. Each number runs as its own independent bot on this server.</p>
    </div>
  </div>

  <!-- ── QR Code Tab ─────────────────────────────────────────────────────── -->
  <div class="tab-panel" id="tab-qr">
    <label for="qr-phone">Phone number <span style="color:#555">(with country code, no +)</span></label>
    <input id="qr-phone" type="tel" placeholder="e.g. 263786831091" autocomplete="off" inputmode="numeric"/>
    <p class="hint">🇿🇼 263786831091 · 🇿🇦 27821234567 · 🇺🇸 16505551234 · 🇬🇧 447911123456</p>
    <button class="btn" id="qrBtn" onclick="startQR()">📷 Get QR Code</button>
    <div id="qr-area" style="margin-top:20px"></div>
  </div>

  <a href="/" class="back">← Back to home</a>
</div>

<script>
let pollTimer   = null;
let qrPollTimer = null;

// ── Tab switching ─────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.tab').forEach((t,i) => t.classList.toggle('active', (tab==='code'&&i===0)||(tab==='qr'&&i===1)));
  document.querySelectorAll('.tab-panel').forEach((p,i) => p.classList.toggle('active', (tab==='code'&&i===0)||(tab==='qr'&&i===1)));
  // Reset QR area when switching away
  if (tab !== 'qr') { clearTimeout(qrRefreshInterval); }
}

// ── QR: kick off session + load QR ────────────────────────────────────────────
let qrRefreshInterval = null;
let qrCurrentPhone    = null;

async function startQR() {
  const phone = document.getElementById('qr-phone').value.replace(/\\D/g,'');
  if (!phone || phone.length < 7) {
    document.getElementById('qr-area').innerHTML =
      '<div class="error-box">⚠️ Enter a valid phone number with country code (no +).</div>';
    return;
  }
  qrCurrentPhone = phone;
  document.getElementById('qrBtn').disabled = true;
  document.getElementById('qr-area').innerHTML =
    '<div class="waiting"><span class="spinner"></span>Starting session for +' + phone + '…</div>';
  clearTimeout(qrRefreshInterval);
  await loadQR();
}

async function loadQR() {
  const area = document.getElementById('qr-area');
  const phone = qrCurrentPhone;
  if (!phone) return;
  try {
    const d = await (await fetch('/api/qr?phone=' + encodeURIComponent(phone))).json();

    if (d.connected) {
      clearTimeout(qrRefreshInterval);
      document.getElementById('qrBtn').disabled = false;
      area.innerHTML = successHTML(null);
      return;
    }

    if (d.error) {
      clearTimeout(qrRefreshInterval);
      document.getElementById('qrBtn').disabled = false;
      area.innerHTML = '<div class="error-box">⚠️ ' + d.error + '</div>';
      return;
    }

    if (!d.qr) {
      const retryMs = (d.retryAfter || 5) * 1000;
      area.innerHTML = \`<div class="waiting"><span class="spinner"></span>Connecting to WhatsApp servers… this can take up to 30 s on first run.</div>
        <div style="text-align:center;margin-top:12px"><button class="refresh-btn" onclick="loadQR()">🔄 Refresh now</button></div>
        <p style="text-align:center;color:#555;font-size:.76rem;margin-top:8px">Retrying automatically in \${d.retryAfter || 5} s…</p>\`;
      clearTimeout(qrRefreshInterval);
      qrRefreshInterval = setTimeout(loadQR, retryMs);
      return;
    }

    clearTimeout(qrRefreshInterval);
    area.innerHTML = \`
<div class="box">
  <div class="box-title">Scan this QR code in WhatsApp</div>
  <ol class="steps">
    <li>Open WhatsApp on <strong>+\${phone}</strong></li>
    <li>Go to <strong>Settings → Linked Devices → Link a Device</strong></li>
    <li>Point your camera at the QR code below</li>
  </ol>
  <div class="qr-wrap">
    <img src="\${d.qr}" alt="QR Code" id="qrImg"/>
  </div>
  <div class="qr-status">⏳ Waiting for scan…</div>
  <div class="qr-expire">QR codes expire every ~20 seconds. <button class="refresh-btn" onclick="loadQR()" style="margin:0 0 0 8px">🔄 Refresh QR</button></div>
</div>\`;

    // Auto-refresh QR every 18 s and poll for connection
    clearTimeout(qrRefreshInterval);
    qrRefreshInterval = setTimeout(loadQR, 18000);
    startConnectedPoll('qr-area', phone);

  } catch(e) {
    area.innerHTML = '<div class="error-box">⚠️ Failed to load QR: ' + e.message + '</div>';
    clearTimeout(qrRefreshInterval);
    document.getElementById('qrBtn').disabled = false;
  }
}

// ── Pairing code flow ─────────────────────────────────────────────────────────
async function startPairing() {
  const phone = document.getElementById('phone').value.replace(/\\D/g,'');
  const res   = document.getElementById('result');
  const btn   = document.getElementById('pairBtn');

  if (!phone || phone.length < 7) {
    res.innerHTML = '<div class="error-box">⚠️ Enter a valid number with country code (no + or spaces).</div>';
    return;
  }

  btn.disabled = true;
  res.innerHTML = '<div class="waiting"><span class="spinner"></span>Requesting code from WhatsApp… (up to 25 s)</div>';

  try {
    const r    = await fetch('/api/pair', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ phone }),
    });
    const data = await r.json();

    if (!r.ok) {
      res.innerHTML = '<div class="error-box">⚠️ ' + (data.error || 'Unknown error.') + '</div>';
      btn.disabled = false;
      return;
    }

    const code = data.code;
    res.innerHTML = \`
<div class="box">
  <div class="box-title">Enter this code in WhatsApp</div>
  <ol class="steps">
    <li>Open WhatsApp on your phone</li>
    <li>Go to <strong>Settings → Linked Devices → Link a Device</strong></li>
    <li>Tap <strong>"Link with phone number instead"</strong></li>
    <li>Enter the code below (tap to copy):</li>
  </ol>
  <p class="code-hint">↓ Tap to copy</p>
  <div class="code" onclick="copyCode(this)" title="Tap to copy">\${code}</div>
  <p style="color:#555;font-size:.76rem;text-align:center;margin-top:4px">⚠️ Code expires in ~60 seconds. Do not close this page.</p>
</div>
<div class="box" id="waitingBox">
  <div class="waiting"><span class="spinner"></span>Waiting for WhatsApp to confirm pairing…</div>
</div>\`;

    startConnectedPoll('waitingBox', phone);

  } catch(e) {
    res.innerHTML = '<div class="error-box">⚠️ Network error: ' + e.message + '</div>';
    btn.disabled = false;
  }
}

// ── Poll /api/pair/connected?phone= until bot is online ──────────────────────
function startConnectedPoll(targetId, phone) {
  if (pollTimer) clearInterval(pollTimer);
  const url = '/api/pair/connected' + (phone ? '?phone=' + encodeURIComponent(phone) : '');
  pollTimer = setInterval(async () => {
    try {
      const d = await (await fetch(url)).json();
      if (d.connected) {
        clearInterval(pollTimer);
        clearTimeout(qrRefreshInterval);
        const el = document.getElementById(targetId);
        if (el) el.innerHTML = successHTML(d.number);
      }
    } catch {}
  }, 2000);
}

function successHTML(number) {
  return \`<div class="success">
  <div class="success-icon">✅</div>
  <h2>Bot is Online!</h2>
  \${number ? '<p>Connected as <strong>+' + number + '</strong></p>' : ''}
  <p style="margin-top:8px">Your bot is now running. You can close this page.</p>
  <p style="margin-top:14px"><a href="/" style="color:#f0c040;text-decoration:none">← Back to home</a></p>
</div>\`;
}

function copyCode(el) {
  navigator.clipboard.writeText(el.textContent.trim()).then(() => {
    el.style.borderColor = '#4caf50';
    el.title = 'Copied!';
    setTimeout(() => el.style.borderColor = '#f0c040', 1200);
  });
}

// Session reset is admin-only in multi-user mode — no function here

// In multi-user mode each phone is independent — no global pre-check needed
</script>
</body>
</html>`;
}


// ─────────────────────────────────────────────────────────────────────────────
// ADMIN PANEL
// ─────────────────────────────────────────────────────────────────────────────

// GET /admin/login
app.get('/admin/login', (req, res) => {
  if (req.session.adminLoggedIn) return res.redirect('/admin');
  const err = req.query.error ? decodeURIComponent(req.query.error) : '';
  const next = req.query.next || '/admin';
  res.send(adminLoginHTML(err, next));
});

// POST /admin/login
app.post('/admin/login', (req, res) => {
  const { username, password } = req.body;
  const next = req.body.next || '/admin';
  if (
    username === config.adminUsername &&
    password === config.adminPassword
  ) {
    req.session.adminLoggedIn = true;
    req.session.adminUser     = username;
    return res.redirect(next);
  }
  return res.redirect('/admin/login?error=' + encodeURIComponent('❌ Invalid username or password.') + '&next=' + encodeURIComponent(next));
});

// POST /admin/logout
app.post('/admin/logout', requireAdmin, (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

// GET /admin — main dashboard (multi-user)
app.get('/admin', requireAdmin, (req, res) => {
  const sm = require('./sessionManager');
  res.send(adminDashboardHTML(sm.getAdminSnapshot()));
});

// ── /admin/api/status — full status JSON for admin polling ───────────────────
app.get('/admin/api/status', requireAdmin, (req, res) => {
  const sm = require('./sessionManager');
  res.json({
    uptime:   Math.floor(process.uptime()),
    started:  new Date(START).toISOString(),
    bot:      config.botName,
    version:  config.botVersion,
    protect:  waProtect.getAll(),
    sessions: sm.getAdminSnapshot(),
  });
});

// ── /admin/api/protect — GET all protect settings ─────────────────────────────
app.get('/admin/api/protect', requireAdmin, (req, res) => {
  res.json(waProtect.getAll());
});

// ── /admin/api/protect — PATCH (partial update any setting) ──────────────────
app.patch('/admin/api/protect', requireAdmin, (req, res) => {
  const allowed = ['waProtect','silentMode','groupOnly','rateLimit','scheduleEnabled','scheduleOnHour','scheduleOffHour'];
  const patch = {};
  for (const k of allowed) {
    if (req.body[k] !== undefined) patch[k] = req.body[k];
  }
  waProtect.set(patch);
  res.json({ ok: true, protect: waProtect.getAll() });
});

// ── /admin/api/protect/allowlist — manage allow list ─────────────────────────
app.post('/admin/api/protect/allowlist', requireAdmin, (req, res) => {
  const { action, jid } = req.body;
  if (!jid) return res.status(400).json({ error: 'jid required' });
  if (action === 'add')    waProtect.addAllow(jid);
  if (action === 'remove') waProtect.removeAllow(jid);
  res.json({ ok: true, allowList: waProtect.getAllowList() });
});

// ── /admin/api/protect/blocklist — manage block list ─────────────────────────
app.post('/admin/api/protect/blocklist', requireAdmin, (req, res) => {
  const { action, jid } = req.body;
  if (!jid) return res.status(400).json({ error: 'jid required' });
  if (action === 'add')    waProtect.addBlock(jid);
  if (action === 'remove') waProtect.removeBlock(jid);
  res.json({ ok: true, blockList: waProtect.getBlockList() });
});

// ── DELETE /admin/api/session/:phone — admin-only session deletion ────────────
app.delete('/admin/api/session/:phone', requireAdmin, async (req, res) => {
  const phone = String(req.params.phone || '').replace(/\D/g, '');
  if (!phone) return res.status(400).json({ error: 'Phone number required.' });
  try {
    const sm = require('./sessionManager');
    await sm.destroySession(phone);
    res.json({ ok: true, message: `Session for ${phone} has been deleted.` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN HTML
// ─────────────────────────────────────────────────────────────────────────────

function adminLoginHTML(errorMsg, next) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Admin Login — NovaSpark Mini</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',system-ui,sans-serif;background:#0a0a0a;color:#e0e0e0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
    .card{background:#141414;border:1px solid #252525;border-radius:18px;padding:44px 40px;max-width:420px;width:100%;box-shadow:0 12px 48px rgba(0,0,0,.7)}
    .logo{text-align:center;margin-bottom:28px}
    .logo h1{font-size:1.7rem;background:linear-gradient(135deg,#f0c040,#f08020);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:4px}
    .logo p{color:#555;font-size:.82rem}
    .badge{display:inline-block;background:#1c1c1c;border:1px solid #2a2a2a;border-radius:20px;padding:5px 14px;font-size:.75rem;color:#888;margin-bottom:24px;text-align:center;width:100%}
    label{display:block;font-size:.82rem;color:#888;margin-bottom:5px;margin-top:16px}
    input{width:100%;padding:12px 14px;background:#0e0e0e;border:1px solid #2a2a2a;border-radius:8px;color:#fff;font-size:.95rem;outline:none;transition:border-color .2s}
    input:focus{border-color:#f0c040}
    .btn{width:100%;margin-top:24px;padding:13px;background:linear-gradient(135deg,#f0c040,#f08020);color:#000;font-weight:700;border:none;border-radius:8px;font-size:1rem;cursor:pointer;transition:opacity .2s;letter-spacing:.03em}
    .btn:hover{opacity:.85}
    .error{background:#180808;border:1px solid #4a1010;border-radius:8px;padding:11px 14px;color:#ff7070;font-size:.84rem;margin-top:16px}
    footer{text-align:center;margin-top:24px;color:#333;font-size:.72rem}
    .lock-icon{font-size:2.4rem;margin-bottom:10px}
  </style>
</head>
<body>
<div class="card">
  <div class="logo">
    <div class="lock-icon">🔐</div>
    <h1>Admin Panel</h1>
    <p>NovaSpark Mini v${config.botVersion}</p>
  </div>
  <div class="badge">🛡️ Restricted access — authorised users only</div>
  <form method="POST" action="/admin/login">
    <input type="hidden" name="next" value="${next}"/>
    <label for="username">Username</label>
    <input id="username" name="username" type="text" placeholder="Enter username" autocomplete="username" required/>
    <label for="password">Password</label>
    <input id="password" name="password" type="password" placeholder="Enter password" autocomplete="current-password" required/>
    ${errorMsg ? `<div class="error">${errorMsg}</div>` : ''}
    <button type="submit" class="btn">🔑 Sign In</button>
  </form>
  <footer>⚡ NovaSpark Mini · By Dev-Ntando</footer>
</div>
</body>
</html>`;
}

function adminDashboardHTML(sessions) {
  const p = waProtect.getAll();
  // Build session rows for initial render (JS will refresh via poll)
  const sessionRows = sessions.map(s => {
    const badge = s.connected
      ? '<span style="color:#4caf50;font-weight:700">🟢 Online</span>'
      : '<span style="color:#f44336">🔴 Offline</span>';
    const num = s.number ? '+' + s.number : s.phone;
    const up  = s.uptime;
    const upStr = (Math.floor(up/3600) ? Math.floor(up/3600)+'h ' : '') +
                  (Math.floor((up%3600)/60) ? Math.floor((up%3600)/60)+'m ' : '') +
                  (up%60) + 's';
    return `<tr data-phone="${s.phone}">
      <td><code style="color:#f0c040">${num}</code></td>
      <td>${badge}</td>
      <td style="color:#888;font-size:.82rem">${upStr}</td>
      <td style="color:#555;font-size:.76rem">${new Date(s.startedAt).toLocaleString()}</td>
      <td><button class="del-btn" onclick="deleteSession('${s.phone}')">🗑️ Delete</button></td>
    </tr>`;
  }).join('') || `<tr><td colspan="5" style="color:#444;text-align:center;padding:20px">No active sessions</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Admin — NovaSpark Mini</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',system-ui,sans-serif;background:#0a0a0a;color:#e0e0e0;min-height:100vh}
    nav{background:#111;border-bottom:1px solid #1e1e1e;padding:14px 28px;display:flex;align-items:center;justify-content:space-between;gap:12px;position:sticky;top:0;z-index:100}
    .nav-brand{font-size:1.05rem;font-weight:700;background:linear-gradient(135deg,#f0c040,#f08020);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
    .nav-user{color:#555;font-size:.8rem}
    .logout-btn{background:none;border:1px solid #2a2a2a;color:#888;border-radius:6px;padding:6px 14px;cursor:pointer;font-size:.8rem;transition:all .2s}
    .logout-btn:hover{border-color:#f44336;color:#f44336}
    main{max-width:960px;margin:0 auto;padding:28px 16px}
    /* Tabs */
    .tabs{display:flex;gap:4px;margin-bottom:24px;border-bottom:1px solid #1e1e1e;padding-bottom:0}
    .tab{padding:10px 18px;background:none;border:none;color:#666;cursor:pointer;font-size:.88rem;border-bottom:2px solid transparent;transition:all .2s;white-space:nowrap}
    .tab:hover{color:#ddd}
    .tab.active{color:#f0c040;border-bottom-color:#f0c040}
    .panel{display:none}.panel.active{display:block}
    /* Section heading */
    h2{font-size:1.1rem;color:#ddd;margin-bottom:16px;display:flex;align-items:center;gap:8px}
    /* Stat grid */
    .stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:22px}
    .stat{background:#141414;border:1px solid #1e1e1e;border-radius:10px;padding:16px}
    .stat-label{font-size:.72rem;color:#555;text-transform:uppercase;letter-spacing:.06em;margin-bottom:5px}
    .stat-value{font-size:1.3rem;font-weight:700;color:#f0c040}
    .stat-value.green{color:#4caf50}.stat-value.red{color:#f44336}.stat-value.muted{color:#888;font-size:.95rem}
    /* Cards */
    .card{background:#141414;border:1px solid #1e1e1e;border-radius:12px;padding:22px;margin-bottom:16px}
    .card-title{font-size:.95rem;font-weight:600;margin-bottom:6px;display:flex;align-items:center;gap:7px}
    .card-desc{color:#555;font-size:.8rem;margin-bottom:18px;line-height:1.5}
    /* Toggle row */
    .toggle-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
    /* Toggle switch */
    .switch{position:relative;display:inline-block;width:50px;height:26px;flex-shrink:0}
    .switch input{opacity:0;width:0;height:0}
    .slider{position:absolute;cursor:pointer;top:0;left:0;right:0;bottom:0;background:#2a2a2a;border-radius:26px;transition:.3s}
    .slider:before{position:absolute;content:"";height:20px;width:20px;left:3px;bottom:3px;background:#666;border-radius:50%;transition:.3s}
    input:checked + .slider{background:linear-gradient(135deg,#f0c040,#f08020)}
    input:checked + .slider:before{transform:translateX(24px);background:#fff}
    /* Status dot */
    .dot{width:10px;height:10px;border-radius:50%;display:inline-block;flex-shrink:0}
    .dot.on{background:#f44336;box-shadow:0 0 7px #f4433688}.dot.off{background:#4caf50;box-shadow:0 0 7px #4caf5088}
    /* Text input row */
    .input-row{display:flex;gap:8px;margin-top:10px}
    .input-row input{flex:1;padding:10px 12px;background:#0e0e0e;border:1px solid #2a2a2a;border-radius:7px;color:#fff;font-size:.88rem;outline:none;transition:border-color .2s}
    .input-row input:focus{border-color:#f0c040}
    .btn-sm{padding:10px 16px;font-size:.82rem;font-weight:600;border:none;border-radius:7px;cursor:pointer;transition:opacity .2s;white-space:nowrap}
    .btn-green{background:#4caf50;color:#fff}.btn-red{background:#f44336;color:#fff}
    .btn-sm:hover{opacity:.82}
    /* Tag list */
    .tag-list{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px;min-height:24px}
    .tag{background:#1a1a1a;border:1px solid #2a2a2a;border-radius:20px;padding:5px 12px;font-size:.76rem;color:#aaa;display:flex;align-items:center;gap:6px}
    .tag button{background:none;border:none;color:#666;cursor:pointer;font-size:.82rem;padding:0;transition:color .2s}
    .tag button:hover{color:#f44336}
    /* Range + number */
    .range-row{display:flex;align-items:center;gap:12px;margin-top:10px}
    .range-row input[type=range]{flex:1;accent-color:#f0c040}
    .range-val{width:40px;text-align:center;color:#f0c040;font-weight:700;font-size:.95rem}
    /* Schedule */
    .hour-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px}
    .hour-row label{color:#888;font-size:.82rem;white-space:nowrap}
    .hour-row input[type=number]{width:70px;padding:8px;background:#0e0e0e;border:1px solid #2a2a2a;border-radius:7px;color:#fff;font-size:.88rem;outline:none;text-align:center}
    .hour-row input:focus{border-color:#f0c040}
    /* Save button */
    .save-btn{margin-top:14px;padding:10px 24px;background:linear-gradient(135deg,#f0c040,#f08020);color:#000;font-weight:700;border:none;border-radius:7px;cursor:pointer;font-size:.88rem;transition:opacity .2s}
    .save-btn:hover{opacity:.85}
    .del-btn{padding:5px 12px;background:#1a0606;border:1px solid #4a1010;color:#ff7070;border-radius:6px;cursor:pointer;font-size:.78rem;transition:all .2s}
    .del-btn:hover{background:#2a0808;border-color:#f44336}
    /* Feedback */
    .feedback{font-size:.8rem;margin-top:8px;min-height:18px;color:#4caf50}
    .feedback.err{color:#f44336}
    /* Quick links */
    .qlinks{display:flex;flex-wrap:wrap;gap:8px}
    .qlink{background:#141414;border:1px solid #1e1e1e;border-radius:7px;padding:8px 14px;color:#888;text-decoration:none;font-size:.8rem;transition:all .2s}
    .qlink:hover{border-color:#f0c040;color:#f0c040}
    footer{text-align:center;color:#222;font-size:.7rem;padding:18px}
    @media(max-width:480px){.tabs{overflow-x:auto}.tab{font-size:.8rem;padding:8px 12px}}
  </style>
</head>
<body>
<nav>
  <span class="nav-brand">⚡ NovaSpark Admin</span>
  <div style="display:flex;align-items:center;gap:14px">
    <span class="nav-user">👤 ${config.adminUsername}</span>
    <form method="POST" action="/admin/logout" style="margin:0">
      <button type="submit" class="logout-btn">🚪 Logout</button>
    </form>
  </div>
</nav>

<main>
  <!-- Tabs -->
  <div class="tabs">
    <button class="tab active" onclick="showTab('sessions',this)">🤖 Sessions</button>
    <button class="tab" onclick="showTab('status',this)">📊 Status</button>
    <button class="tab" onclick="showTab('lock',this)">🔒 Master Lock</button>
    <button class="tab" onclick="showTab('modes',this)">🎛️ Modes</button>
    <button class="tab" onclick="showTab('lists',this)">📋 Lists</button>
    <button class="tab" onclick="showTab('rate',this)">⏱️ Rate Limit</button>
    <button class="tab" onclick="showTab('schedule',this)">🕐 Schedule</button>
    <button class="tab" onclick="showTab('links',this)">🔗 Links</button>
  </div>

  <!-- ── TAB: Sessions ── -->
  <div id="tab-sessions" class="panel active">
    <h2>🤖 Running Bot Sessions</h2>
    <div class="card">
      <div class="card-title">📱 Connected WhatsApp Numbers</div>
      <div class="card-desc">All active sessions on this server. Only admins can delete sessions. Users cannot remove their own bots.</div>
      <table id="sessionsTable" style="width:100%;border-collapse:collapse;margin-top:14px;font-size:.86rem">
        <thead>
          <tr style="border-bottom:1px solid #2a2a2a;color:#666;text-align:left">
            <th style="padding:8px 6px">📱 Number</th>
            <th style="padding:8px 6px">Status</th>
            <th style="padding:8px 6px">Uptime</th>
            <th style="padding:8px 6px">Started</th>
            <th style="padding:8px 6px">Action</th>
          </tr>
        </thead>
        <tbody id="sessionsBody">${sessionRows}</tbody>
      </table>
      <div class="feedback" id="sessionFb" style="margin-top:10px"></div>
    </div>
  </div>

  <!-- ── TAB: Status ── -->
  <div id="tab-status" class="panel">
    <h2>📊 Bot Status</h2>
    <div class="stat-grid">
      <div class="stat"><div class="stat-label">Sessions Online</div><div class="stat-value" id="sConn">${sessions.filter(s=>s.connected).length} / ${sessions.length}</div></div>
      <div class="stat"><div class="stat-label">Active Numbers</div><div class="stat-value muted" id="sNum">${sessions.filter(s=>s.connected).map(s=>'+'+s.number).join(', ') || '—'}</div></div>
      <div class="stat"><div class="stat-label">Uptime</div><div class="stat-value muted" id="sUp">—</div></div>
      <div class="stat"><div class="stat-label">Bot</div><div class="stat-value muted">${config.botName} v${config.botVersion}</div></div>
      <div class="stat"><div class="stat-label">Master Lock</div><div class="stat-value" id="sLock">${p.waProtect ? '<span style="color:#f44336">🔒 ON</span>' : '<span style="color:#4caf50">🔓 OFF</span>'}</div></div>
      <div class="stat"><div class="stat-label">Silent Mode</div><div class="stat-value muted" id="sSilent">${p.silentMode ? '🤫 ON' : 'OFF'}</div></div>
      <div class="stat"><div class="stat-label">Group Only</div><div class="stat-value muted" id="sGroup">${p.groupOnly ? '👥 ON' : 'OFF'}</div></div>
      <div class="stat"><div class="stat-label">Rate Limit</div><div class="stat-value muted" id="sRate">${p.rateLimit > 0 ? p.rateLimit+'/min' : 'OFF'}</div></div>
    </div>
    <div class="card">
      <div class="card-title">🤖 Anti-Ban Engine</div>
      <div class="card-desc">
        Active — bot uses human-like typing delays, presence updates, message pacing, realistic Chrome browser fingerprint, and jittered reconnect delays to behave like a real WhatsApp client.
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        <span style="background:#0d1f0d;border:1px solid #1a4a1a;border-radius:6px;padding:5px 12px;font-size:.76rem;color:#4caf50">✅ Human typing delays</span>
        <span style="background:#0d1f0d;border:1px solid #1a4a1a;border-radius:6px;padding:5px 12px;font-size:.76rem;color:#4caf50">✅ Presence composing/paused</span>
        <span style="background:#0d1f0d;border:1px solid #1a4a1a;border-radius:6px;padding:5px 12px;font-size:.76rem;color:#4caf50">✅ Message rate limiter</span>
        <span style="background:#0d1f0d;border:1px solid #1a4a1a;border-radius:6px;padding:5px 12px;font-size:.76rem;color:#4caf50">✅ Chrome browser fingerprint</span>
        <span style="background:#0d1f0d;border:1px solid #1a4a1a;border-radius:6px;padding:5px 12px;font-size:.76rem;color:#4caf50">✅ Jittered reconnect delays</span>
        <span style="background:#0d1f0d;border:1px solid #1a4a1a;border-radius:6px;padding:5px 12px;font-size:.76rem;color:#4caf50">✅ Read receipt pacing</span>
      </div>
    </div>
  </div>

  <!-- ── TAB: Master Lock ── -->
  <div id="tab-lock" class="panel">
    <h2>🔒 Master Lock</h2>
    <div class="card">
      <div class="card-title"><span class="dot" id="lockDot"></span> WA Protection</div>
      <div class="card-desc">
        When <b>ON</b>, ALL non-owner users are immediately blocked from using any commands or triggering any auto-replies.
        The bot replies with a lock message. Only the owner phone number can interact.
        Persists across restarts. Override with Allow List.
      </div>
      <div class="toggle-row">
        <span id="lockStatusText" style="font-size:.88rem;color:#aaa"></span>
        <label class="switch">
          <input type="checkbox" id="lockToggle" onchange="setProtect('waProtect', this.checked)"/>
          <span class="slider"></span>
        </label>
      </div>
      <div class="feedback" id="lockFeedback"></div>
    </div>
  </div>

  <!-- ── TAB: Modes ── -->
  <div id="tab-modes" class="panel">
    <h2>🎛️ Protection Modes</h2>

    <div class="card">
      <div class="card-title">🤫 Silent Mode</div>
      <div class="card-desc">Bot reads all messages but <b>never replies</b> to non-owner users. No lock message, no auto-replies — completely silent. Can be combined with Master Lock.</div>
      <div class="toggle-row">
        <span id="silentStatusText" style="font-size:.88rem;color:#aaa"></span>
        <label class="switch">
          <input type="checkbox" id="silentToggle" onchange="setProtect('silentMode', this.checked)"/>
          <span class="slider"></span>
        </label>
      </div>
      <div class="feedback" id="silentFeedback"></div>
    </div>

    <div class="card">
      <div class="card-title">👥 Group-Only Mode</div>
      <div class="card-desc">Non-owner users can only interact with the bot in <b>group chats</b>. Direct messages are blocked with a friendly redirect message.</div>
      <div class="toggle-row">
        <span id="groupStatusText" style="font-size:.88rem;color:#aaa"></span>
        <label class="switch">
          <input type="checkbox" id="groupToggle" onchange="setProtect('groupOnly', this.checked)"/>
          <span class="slider"></span>
        </label>
      </div>
      <div class="feedback" id="groupFeedback"></div>
    </div>
  </div>

  <!-- ── TAB: Lists ── -->
  <div id="tab-lists" class="panel">
    <h2>📋 Allow & Block Lists</h2>

    <div class="card">
      <div class="card-title">✅ Allow List</div>
      <div class="card-desc">These numbers bypass <b>all</b> protection (Master Lock, Silent Mode, Group-Only, Rate Limit). Enter phone number with country code (no + or spaces) or full JID.</div>
      <div class="input-row">
        <input id="allowInput" type="text" placeholder="e.g. 263786831091"/>
        <button class="btn-sm btn-green" onclick="listAction('allowlist','add',document.getElementById('allowInput').value,'allowInput','allowTags','allowFb')">+ Add</button>
      </div>
      <div class="tag-list" id="allowTags"></div>
      <div class="feedback" id="allowFb"></div>
    </div>

    <div class="card">
      <div class="card-title">🚫 Block List</div>
      <div class="card-desc">These numbers are <b>always silently blocked</b> — no reply, no reaction. Even when protection is off. Add spammers, abusers, or any number to permanently ignore.</div>
      <div class="input-row">
        <input id="blockInput" type="text" placeholder="e.g. 263786831091"/>
        <button class="btn-sm btn-red" onclick="listAction('blocklist','add',document.getElementById('blockInput').value,'blockInput','blockTags','blockFb')">+ Block</button>
      </div>
      <div class="tag-list" id="blockTags"></div>
      <div class="feedback" id="blockFb"></div>
    </div>
  </div>

  <!-- ── TAB: Rate Limit ── -->
  <div id="tab-rate" class="panel">
    <h2>⏱️ Rate Limit</h2>
    <div class="card">
      <div class="card-title">📈 Messages Per Minute</div>
      <div class="card-desc">
        Limit how many messages a single user can send per minute. If exceeded, the bot temporarily ignores them with a slow-down message.
        Set to <b>0</b> to disable. Resets automatically every 60 seconds.
        Numbers on the Allow List are exempt.
      </div>
      <div class="range-row">
        <input type="range" min="0" max="60" step="1" id="rateRange" oninput="document.getElementById('rateVal').textContent=this.value"/>
        <div class="range-val" id="rateVal">0</div>
        <span style="color:#555;font-size:.8rem">/min</span>
      </div>
      <button class="save-btn" onclick="saveRate()">💾 Save Rate Limit</button>
      <div class="feedback" id="rateFb"></div>
    </div>
  </div>

  <!-- ── TAB: Schedule ── -->
  <div id="tab-schedule" class="panel">
    <h2>🕐 Scheduled Protection</h2>
    <div class="card">
      <div class="card-title">📅 Auto On/Off by Hour</div>
      <div class="card-desc">
        Automatically enable WA Protection at a set hour and disable it at another.
        Useful for overnight protection (e.g. ON at 22:00, OFF at 07:00).
        The schedule is checked every minute. 24-hour format.
      </div>
      <div class="toggle-row" style="margin-bottom:14px">
        <span style="font-size:.88rem;color:#aaa" id="schedStatusText"></span>
        <label class="switch">
          <input type="checkbox" id="schedToggle" onchange="setProtect('scheduleEnabled', this.checked)"/>
          <span class="slider"></span>
        </label>
      </div>
      <div class="hour-row">
        <label>🔒 Enable at hour:</label>
        <input type="number" id="schedOn" min="0" max="23" value="${p.scheduleOnHour}"/>
        <label>🔓 Disable at hour:</label>
        <input type="number" id="schedOff" min="0" max="23" value="${p.scheduleOffHour}"/>
      </div>
      <button class="save-btn" onclick="saveSchedule()">💾 Save Schedule</button>
      <div class="feedback" id="schedFb"></div>
    </div>
  </div>

  <!-- ── TAB: Links ── -->
  <div id="tab-links" class="panel">
    <h2>🔗 Quick Links</h2>
    <div class="qlinks">
      <a href="/pair"       class="qlink">🔗 Pair WhatsApp</a>
      <a href="/api/status" class="qlink">📊 API Status</a>
      <a href="/health"     class="qlink">🏥 Health</a>
      <a href="/"           class="qlink">🏠 Home</a>
    </div>
  </div>
</main>

<footer>⚡ NovaSpark Mini v${config.botVersion} · Admin Panel · By Dev-Ntando</footer>

<script>
// ── Tab switcher ───────────────────────────────────────────────────────────────
function showTab(name, btn) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  btn.classList.add('active');
}

// ── Uptime formatter ──────────────────────────────────────────────────────────
function fmtUp(s) {
  const h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sec = s%60;
  return (h?h+'h ':'')+(m?m+'m ':'')+sec+'s';
}

// ── Apply fetched state to UI ─────────────────────────────────────────────────
function applyState(d) {
  // Status tab
  document.getElementById('sConn').innerHTML  = d.connected ? '🟢 Online' : '🔴 Offline';
  document.getElementById('sNum').textContent  = d.number ? '+'+d.number : '—';
  document.getElementById('sUp').textContent   = fmtUp(d.uptime);
  document.getElementById('sLock').innerHTML   = d.protect.waProtect ? '<span style="color:#f44336">🔒 ON</span>' : '<span style="color:#4caf50">🔓 OFF</span>';
  document.getElementById('sSilent').textContent = d.protect.silentMode ? '🤫 ON' : 'OFF';
  document.getElementById('sGroup').textContent  = d.protect.groupOnly  ? '👥 ON' : 'OFF';
  document.getElementById('sRate').textContent   = d.protect.rateLimit > 0 ? d.protect.rateLimit+'/min' : 'OFF';
  // Lock tab
  setToggleUI('lockToggle','lockDot','lockStatusText', d.protect.waProtect, '🔒 Master lock is ON — users blocked','🔓 Master lock is OFF');
  // Modes
  setToggleUI('silentToggle', null, 'silentStatusText', d.protect.silentMode, '🤫 Silent mode ON','Silent mode OFF');
  setToggleUI('groupToggle',  null, 'groupStatusText',  d.protect.groupOnly,  '👥 Group-only ON','Group-only OFF');
  // Rate
  const rr = document.getElementById('rateRange');
  if (rr && !rr._dirty) { rr.value = d.protect.rateLimit; document.getElementById('rateVal').textContent = d.protect.rateLimit; }
  // Schedule
  setToggleUI('schedToggle', null, 'schedStatusText', d.protect.scheduleEnabled, '📅 Schedule ON','Schedule OFF');
  const son  = document.getElementById('schedOn');
  const soff = document.getElementById('schedOff');
  if (son  && !son._dirty)  son.value  = d.protect.scheduleOnHour;
  if (soff && !soff._dirty) soff.value = d.protect.scheduleOffHour;
  // Lists
  renderTags('allowTags', d.protect.allowList || [], 'allowlist');
  renderTags('blockTags', d.protect.blockList || [], 'blocklist');
}

function setToggleUI(toggleId, dotId, textId, isOn, onText, offText) {
  const el = document.getElementById(toggleId);
  if (el) el.checked = isOn;
  if (dotId) {
    const dot = document.getElementById(dotId);
    if (dot) { dot.className = 'dot ' + (isOn ? 'on' : 'off'); }
  }
  const txt = document.getElementById(textId);
  if (txt) txt.textContent = isOn ? onText : offText;
}

// ── Tag list renderer ─────────────────────────────────────────────────────────
function renderTags(containerId, items, listType) {
  const c = document.getElementById(containerId);
  if (!c) return;
  c.innerHTML = items.length === 0
    ? '<span style="color:#444;font-size:.76rem">No entries</span>'
    : items.map(jid => {
        const clean = jid.replace('@s.whatsapp.net','');
        return '<span class="tag">'+clean+'<button onclick="listAction(\''+listType+'\',\'remove\',\''+jid+'\',null,\''+containerId+'\',null)" title="Remove">✕</button></span>';
      }).join('');
}

// ── API helpers ───────────────────────────────────────────────────────────────
async function api(method, url, body) {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json();
}

function flash(id, msg, isErr) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = 'feedback' + (isErr ? ' err' : '');
  setTimeout(() => { if (el) el.textContent = ''; }, 3500);
}

// ── Toggle a boolean protect setting ─────────────────────────────────────────
async function setProtect(key, value) {
  const fbMap = { waProtect:'lockFeedback', silentMode:'silentFeedback', groupOnly:'groupFeedback', scheduleEnabled:'schedFb' };
  try {
    const d = await api('PATCH', '/admin/api/protect', { [key]: value });
    applyState({ connected: null, number: null, uptime: 0, protect: d.protect });
    flash(fbMap[key]||'lockFeedback', '✅ Saved');
  } catch(e) { flash(fbMap[key]||'lockFeedback', '⚠️ '+e.message, true); }
}

// ── Rate limit save ───────────────────────────────────────────────────────────
async function saveRate() {
  const val = parseInt(document.getElementById('rateRange').value, 10);
  try {
    const d = await api('PATCH', '/admin/api/protect', { rateLimit: val });
    flash('rateFb', '✅ Rate limit set to '+(val>0?val+'/min':'disabled'));
  } catch(e) { flash('rateFb', '⚠️ '+e.message, true); }
}

// ── Schedule save ─────────────────────────────────────────────────────────────
async function saveSchedule() {
  const on  = parseInt(document.getElementById('schedOn').value, 10);
  const off = parseInt(document.getElementById('schedOff').value, 10);
  if (isNaN(on)||isNaN(off)||on<0||on>23||off<0||off>23) {
    flash('schedFb', '⚠️ Hours must be 0-23', true); return;
  }
  try {
    await api('PATCH', '/admin/api/protect', { scheduleOnHour: on, scheduleOffHour: off });
    flash('schedFb', '✅ Schedule saved');
  } catch(e) { flash('schedFb', '⚠️ '+e.message, true); }
}

// ── Allow/Block list actions ──────────────────────────────────────────────────
async function listAction(listType, action, jid, inputId, tagsId, fbId) {
  if (!jid || !jid.trim()) { if(fbId) flash(fbId,'⚠️ Enter a number',true); return; }
  try {
    const d = await api('POST', '/admin/api/protect/'+listType, { action, jid: jid.trim() });
    const items = d.allowList || d.blockList || [];
    renderTags(tagsId, items, listType);
    if (inputId) document.getElementById(inputId).value = '';
    if (fbId) flash(fbId, action==='add' ? '✅ Added' : '✅ Removed');
    // Refresh full state
    pollStatus();
  } catch(e) { if(fbId) flash(fbId, '⚠️ '+e.message, true); }
}

// ── Status poll every 5 s ─────────────────────────────────────────────────────
// ── Sessions table renderer ───────────────────────────────────────────────────
function renderSessions(sessions) {
  const tbody = document.getElementById('sessionsBody');
  if (!tbody) return;
  if (!sessions || sessions.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="color:#444;text-align:center;padding:20px">No active sessions</td></tr>';
    return;
  }
  tbody.innerHTML = sessions.map(s => {
    const badge = s.connected
      ? '<span style="color:#4caf50;font-weight:700">🟢 Online</span>'
      : '<span style="color:#f44336">🔴 Offline</span>';
    const num   = s.number ? '+' + s.number : s.phone;
    const up    = s.uptime || 0;
    const upStr = (Math.floor(up/3600) ? Math.floor(up/3600)+'h ' : '') +
                  (Math.floor((up%3600)/60) ? Math.floor((up%3600)/60)+'m ' : '') +
                  (up%60) + 's';
    const started = new Date(s.startedAt).toLocaleString();
    return \`<tr data-phone="\${s.phone}">
      <td><code style="color:#f0c040">\${num}</code></td>
      <td>\${badge}</td>
      <td style="color:#888;font-size:.82rem">\${upStr}</td>
      <td style="color:#555;font-size:.76rem">\${started}</td>
      <td><button class="del-btn" onclick="deleteSession('\${s.phone}')">🗑️ Delete</button></td>
    </tr>\`;
  }).join('');
}

// ── Admin: delete a session ───────────────────────────────────────────────────
async function deleteSession(phone) {
  if (!confirm('Delete session for ' + phone + '?\\nThis will disconnect and permanently remove this bot. Cannot be undone.')) return;
  try {
    const r = await fetch('/admin/api/session/' + phone, { method: 'DELETE' });
    const d = await r.json();
    if (d.ok) {
      flash('sessionFb', '✅ Session deleted: ' + phone);
      pollStatus();
    } else {
      flash('sessionFb', '⚠️ ' + (d.error || 'Delete failed'), true);
    }
  } catch(e) { flash('sessionFb', '⚠️ Network error: ' + e.message, true); }
}

async function pollStatus() {
  try {
    const d = await (await fetch('/admin/api/status')).json();
    applyState(d);
    if (d.sessions) renderSessions(d.sessions);
  } catch {}
}
pollStatus();
setInterval(pollStatus, 5000);
</script>
</body>
</html>`;
}

// ── Export the bare express app so index.js can call app.listen() ─────────────
// (index.js owns the port binding for multi-user mode)
module.exports = app;

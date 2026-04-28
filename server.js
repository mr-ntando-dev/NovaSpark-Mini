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

const express = require('express');
const path    = require('path');
const config  = require('./config');

const app   = express();
const START = Date.now();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Health (Render keep-alive) ────────────────────────────────────────────────
app.get('/health', (_, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// ── Bot status ────────────────────────────────────────────────────────────────
app.get('/api/status', (_, res) => {
  // botState is imported lazily to avoid circular-require issues at startup
  const { botState } = require('./index');
  res.json({
    bot:       config.botName,
    version:   config.botVersion,
    uptime:    Math.floor(process.uptime()),
    started:   new Date(START).toISOString(),
    connected: botState.connected,
    number:    botState.number,
  });
});

// ── POST /api/pair ─────────────────────────────────────────────────────────────
// Places a pairing request on the live bot socket and returns the 8-digit code.
// The user enters that code in WhatsApp. When WhatsApp confirms, the bot socket
// fires "open" and starts running — completely automatically.
app.post('/api/pair', async (req, res) => {
  const phone = String(req.body.phone || '').replace(/\D/g, '');
  if (!phone || phone.length < 7)
    return res.status(400).json({ error: 'Please enter a valid phone number (country code + number, no +).' });

  const { botState } = require('./index');

  if (botState.connected)
    return res.status(409).json({ error: 'Bot is already connected! No need to pair again.' });

  if (!botState.socket)
    return res.status(503).json({ error: 'Bot socket is still initialising. Wait 5 seconds and try again.' });

  // If already a pending request for this number, wait for it
  if (botState.pairRequest) {
    return res.status(429).json({ error: 'A pairing request is already in progress. Please wait.' });
  }

  try {
    // Request the pairing code directly on the live socket
    await new Promise(r => setTimeout(r, 800)); // short stabilise delay
    const code = await botState.socket.requestPairingCode(phone);
    res.json({ code });
  } catch (e) {
    res.status(500).json({ error: 'Failed to generate pairing code: ' + e.message });
  }
});

// ── GET /api/pair/connected — long-poll until bot comes online ─────────────────
// The browser polls this every 3 s after the user enters the pairing code.
// Returns { connected: true, number } when the bot goes online.
app.get('/api/pair/connected', (_, res) => {
  const { botState } = require('./index');
  res.json({ connected: botState.connected, number: botState.number });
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
  <title>⚡ NovaSpark Mini</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',system-ui,sans-serif;background:#0d0d0d;color:#e0e0e0;min-height:100vh;display:flex;align-items:center;justify-content:center}
    .card{background:#161616;border:1px solid #2a2a2a;border-radius:16px;padding:44px;max-width:520px;width:90%;text-align:center;box-shadow:0 8px 40px rgba(0,0,0,.5)}
    h1{font-size:2rem;background:linear-gradient(135deg,#f0c040,#f08020);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:8px}
    .sub{color:#777;margin-bottom:28px;font-size:.95rem}
    .status-row{display:flex;align-items:center;justify-content:center;gap:8px;background:#1a1a1a;border:1px solid #2a2a2a;border-radius:30px;padding:9px 20px;margin-bottom:28px;font-size:.88rem;width:fit-content;margin-left:auto;margin-right:auto}
    .dot{width:10px;height:10px;border-radius:50%;background:#f0c040;animation:pulse 1.5s infinite}
    .dot.green{background:#4caf50;animation:none}
    @keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
    .btn{display:inline-block;padding:13px 34px;background:linear-gradient(135deg,#f0c040,#f08020);color:#000;font-weight:700;border-radius:8px;text-decoration:none;font-size:1rem;transition:opacity .2s}
    .btn:hover{opacity:.82}
    .links{margin-top:22px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
    .link{color:#777;text-decoration:none;font-size:.82rem;border:1px solid #2a2a2a;padding:6px 14px;border-radius:20px;transition:all .2s}
    .link:hover{border-color:#f0c040;color:#f0c040}
    footer{margin-top:30px;color:#444;font-size:.75rem}
  </style>
</head>
<body>
<div class="card">
  <h1>⚡ NovaSpark Mini</h1>
  <p class="sub">WhatsApp MD Bot · Powered by Baileys · By Dev-Ntando</p>
  <div class="status-row" id="statusRow">
    <span class="dot" id="statusDot"></span>
    <span id="statusText">Checking status…</span>
  </div>
  <a href="/pair" class="btn" id="pairLink">🔗 Pair Your WhatsApp</a>
  <div class="links">
    <a href="/api/status" class="link">📊 API Status</a>
    <a href="/health"    class="link">🏥 Health</a>
  </div>
  <footer>NovaSpark Mini v${config.botVersion} · github.com/dev-modder/NovaSpark-Mini</footer>
</div>
<script>
async function checkStatus() {
  try {
    const d = await (await fetch('/api/status')).json();
    const dot  = document.getElementById('statusDot');
    const txt  = document.getElementById('statusText');
    const link = document.getElementById('pairLink');
    if (d.connected) {
      dot.className = 'dot green';
      txt.textContent = '✅ Online — +' + d.number;
      link.textContent = '✅ Bot is connected';
      link.style.background = '#1a3a1a';
      link.style.color = '#4caf50';
      link.style.pointerEvents = 'none';
    } else {
      dot.className = 'dot';
      txt.textContent = 'Not connected — visit /pair';
    }
  } catch {}
}
checkStatus();
setInterval(checkStatus, 5000);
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
    .card{background:#161616;border:1px solid #2a2a2a;border-radius:16px;padding:40px;max-width:560px;width:100%;box-shadow:0 8px 40px rgba(0,0,0,.5)}
    h1{font-size:1.6rem;background:linear-gradient(135deg,#f0c040,#f08020);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:6px}
    .sub{color:#666;font-size:.87rem;margin-bottom:26px}
    label{display:block;margin-bottom:6px;font-size:.87rem;color:#aaa}
    input{width:100%;padding:13px 14px;background:#111;border:1px solid #2a2a2a;border-radius:8px;color:#fff;font-size:1rem;outline:none;transition:border-color .2s}
    input:focus{border-color:#f0c040}
    .hint{font-size:.76rem;color:#555;margin-top:4px;margin-bottom:20px}
    .btn{width:100%;padding:13px;background:linear-gradient(135deg,#f0c040,#f08020);color:#000;font-weight:700;border:none;border-radius:8px;font-size:1rem;cursor:pointer;transition:opacity .2s}
    .btn:hover{opacity:.84}
    .btn:disabled{opacity:.45;cursor:not-allowed}
    #result{margin-top:26px}
    .box{background:#111;border:1px solid #2a2a2a;border-radius:10px;padding:18px;margin-bottom:14px}
    .box-title{font-weight:700;color:#f0c040;margin-bottom:8px;font-size:.92rem}
    .code{font-family:monospace;font-size:2.2rem;letter-spacing:.35em;text-align:center;color:#fff;background:#1a1a1a;border:2px solid #f0c040;border-radius:8px;padding:14px 10px;margin:10px 0;user-select:all;cursor:pointer;transition:border-color .2s}
    .code:hover{border-color:#f08020}
    .code-hint{text-align:center;color:#666;font-size:.76rem;margin-bottom:2px}
    .steps{list-style:none;counter-reset:s;padding:0}
    .steps li{counter-increment:s;padding:7px 0 7px 34px;position:relative;color:#bbb;font-size:.86rem;border-bottom:1px solid #1e1e1e}
    .steps li:last-child{border-bottom:none}
    .steps li::before{content:counter(s);position:absolute;left:0;top:7px;width:22px;height:22px;background:#f0c04015;border:1px solid #f0c040;border-radius:50%;text-align:center;line-height:20px;font-size:.74rem;color:#f0c040;font-weight:700}
    .success{background:#0a1f0a;border:1px solid #2a4a2a;border-radius:10px;padding:20px;text-align:center}
    .success-icon{font-size:2.5rem;margin-bottom:8px}
    .success h2{color:#4caf50;margin-bottom:6px}
    .success p{color:#888;font-size:.88rem}
    .error-box{background:#1a0606;border:1px solid #4a1a1a;border-radius:8px;padding:13px;color:#ff7070;font-size:.86rem;margin-top:14px}
    .spinner{display:inline-block;width:18px;height:18px;border:2px solid #333;border-top-color:#f0c040;border-radius:50%;animation:spin .7s linear infinite;vertical-align:middle;margin-right:8px}
    .waiting{display:flex;align-items:center;gap:10px;color:#888;font-size:.88rem;padding:14px 0}
    @keyframes spin{to{transform:rotate(360deg)}}
    a.back{display:inline-block;margin-top:18px;color:#666;text-decoration:none;font-size:.83rem}
    a.back:hover{color:#f0c040}
    code{background:#1a1a1a;padding:2px 6px;border-radius:4px;font-size:.85em}
  </style>
</head>
<body>
<div class="card">
  <h1>🔗 Pair Your WhatsApp</h1>
  <p class="sub">Enter your number, get an 8-digit code, type it in WhatsApp — bot starts automatically.</p>

  <label for="phone">Phone number <span style="color:#555">(country code + number, no +)</span></label>
  <input id="phone" type="tel" placeholder="e.g. 263786831091" autocomplete="off" inputmode="numeric"/>
  <p class="hint">🇿🇼 263786831091 · 🇿🇦 27821234567 · 🇺🇸 16505551234 · 🇬🇧 447911123456</p>

  <button class="btn" id="pairBtn" onclick="startPairing()">⚡ Get Pairing Code</button>

  <div id="result"></div>
  <a href="/" class="back">← Back to home</a>
</div>

<script>
let pollTimer = null;

async function startPairing() {
  const phone = document.getElementById('phone').value.replace(/\\D/g,'');
  const res   = document.getElementById('result');
  const btn   = document.getElementById('pairBtn');

  if (!phone || phone.length < 7) {
    res.innerHTML = '<div class="error-box">⚠️ Enter a valid number with country code (no + or spaces).</div>';
    return;
  }

  btn.disabled = true;
  res.innerHTML = '<div class="waiting"><span class="spinner"></span>Requesting code from WhatsApp… (up to 10 s)</div>';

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
  <div class="box-title">Step 1 — Enter this code in WhatsApp</div>
  <ol class="steps">
    <li>Open WhatsApp on your phone</li>
    <li>Go to <strong>Settings → Linked Devices → Link a Device</strong></li>
    <li>Tap <strong>"Link with phone number instead"</strong></li>
    <li>Enter the code below (tap to copy):</li>
  </ol>
  <p class="code-hint">Tap to copy</p>
  <div class="code" onclick="copyCode(this)">\${code}</div>
  <p style="text-align:center;color:#555;font-size:.76rem">Code expires in ~60 s · waiting for confirmation…</p>
</div>
<div class="box" id="waitingBox">
  <div class="waiting"><span class="spinner"></span>Waiting for WhatsApp to confirm pairing…</div>
</div>\`;

    // Poll /api/pair/connected every 2 s — when bot goes online, show success
    startPolling();

  } catch(e) {
    res.innerHTML = '<div class="error-box">⚠️ Network error: ' + e.message + '</div>';
    btn.disabled = false;
  }
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    try {
      const d = await (await fetch('/api/pair/connected')).json();
      if (d.connected) {
        clearInterval(pollTimer);
        document.getElementById('waitingBox').innerHTML = \`
<div class="success">
  <div class="success-icon">✅</div>
  <h2>Bot is Online!</h2>
  <p>Connected as <strong>+\${d.number || '?'}</strong></p>
  <p style="margin-top:8px">Your bot is now running. No restart needed.</p>
  <p style="margin-top:14px"><a href="/" style="color:#f0c040;text-decoration:none">← Back to home</a></p>
</div>\`;
      }
    } catch {}
  }, 2000);
}

function copyCode(el) {
  navigator.clipboard.writeText(el.textContent.trim()).then(() => {
    el.style.borderColor = '#4caf50';
    el.title = 'Copied!';
    setTimeout(() => el.style.borderColor = '#f0c040', 1200);
  });
}

// Pre-check: if bot is already connected, show that immediately
(async () => {
  try {
    const d = await (await fetch('/api/pair/connected')).json();
    if (d.connected) {
      document.getElementById('result').innerHTML = \`
<div class="success" style="margin-top:20px">
  <div class="success-icon">✅</div>
  <h2>Already Online</h2>
  <p>Bot is connected as <strong>+\${d.number || '?'}</strong></p>
  <p style="margin-top:14px"><a href="/" style="color:#f0c040;text-decoration:none">← Back to home</a></p>
</div>\`;
      document.getElementById('pairBtn').disabled = true;
      document.getElementById('pairBtn').textContent = '✅ Already Connected';
    }
  } catch {}
})();
</script>
</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
function startServer() {
  const port = config.port;
  app.listen(port, () => {
    _orig.log(`🌐 Web server on port ${port} — http://localhost:${port}/pair`);
  });
}

const _orig = { log: console.log };
module.exports = { startServer, app };

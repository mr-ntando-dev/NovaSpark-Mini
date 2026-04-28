/**
 * ⚡ NovaSpark Mini — Web Pairing Server
 *
 *  GET  /           → Landing page / pairing UI
 *  GET  /health     → Render keep-alive ping
 *  GET  /pair       → Pairing page (generate SESSION_ID from phone number)
 *  POST /api/pair   → { phone } → { sessionID } (background pairing flow)
 *  GET  /api/status → Bot runtime status JSON
 *
 * By Dev-Ntando
 */
'use strict';

const express = require('express');
const path    = require('path');
const config  = require('./config');

const app    = express();
const START  = Date.now();

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Health check (Render keep-alive) ─────────────────────────────────────────
app.get('/health', (_, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// ── Bot status ────────────────────────────────────────────────────────────────
app.get('/api/status', (_, res) => {
  res.json({
    bot:     config.botName,
    version: config.botVersion,
    uptime:  Math.floor(process.uptime()),
    started: new Date(START).toISOString(),
    connected: global.BOT_CONNECTED || false,
    number: global.BOT_NUMBER || null,
  });
});

// ── Landing page ──────────────────────────────────────────────────────────────
app.get('/', (_, res) => {
  res.send(landingHTML());
});

// ── Pairing page ──────────────────────────────────────────────────────────────
app.get('/pair', (_, res) => {
  res.send(pairingHTML());
});

// ── POST /api/pair — phone number pairing ─────────────────────────────────────
// Returns the pairing code immediately; SESSION_ID is fetched via poll once linked.
app.post('/api/pair', async (req, res) => {
  const phone = String(req.body.phone || '').replace(/\D/g, '');
  if (!phone || phone.length < 7)
    return res.status(400).json({ error: 'Invalid phone number.' });

  try {
    const { code } = await generatePairingSession(phone);
    res.json({ code });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Pairing logic — spins up a temporary Baileys socket just for code generation
// ─────────────────────────────────────────────────────────────────────────────
const activePairingSessions = new Map();

async function generatePairingSession(phone) {
  // Return cached session if already pairing this number
  if (activePairingSessions.has(phone)) {
    return activePairingSessions.get(phone);
  }

  const {
    default: makeWASocket,
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    DisconnectReason,
  } = require('@whiskeysockets/baileys');
  const pino = require('pino');
  const fs   = require('fs');
  const path = require('path');
  const os   = require('os');
  const { encodeSession } = require('./utils/session');

  const tmpDir = path.join(os.tmpdir(), `ns_pair_${phone}_${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(tmpDir);
  const { version }          = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth:               state,
    logger:             pino({ level: 'silent' }),
    printQRInTerminal:  false,
    mobile:             false,
  });

  // Request pairing code
  await new Promise(r => setTimeout(r, 2000)); // let socket init
  const code = await sock.requestPairingCode(phone);

  const promise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      sock.end();
      activePairingSessions.delete(phone);
      reject(new Error('Pairing timed out (5 min). Please try again.'));
    }, 5 * 60 * 1000);

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async ({ connection }) => {
      if (connection === 'open') {
        clearTimeout(timeout);
        try {
          const credsPath = path.join(tmpDir, 'creds.json');
          const sessionID = encodeSession(credsPath);
          resolve({ code, sessionID });
        } catch (e) {
          reject(e);
        } finally {
          sock.end();
          activePairingSessions.delete(phone);
          try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
        }
      }
      if (connection === 'close') {
        const err = arguments[0]?.lastDisconnect?.error;
        if (err?.output?.statusCode !== DisconnectReason.loggedOut) {
          // ignore — pairing sometimes closes then reopens
        }
      }
    });
  });

  // Store { code, promise } so the HTTP response can return the code immediately
  activePairingSessions.set(phone, { code, promise });
  return { code, promise };
}

// ─────────────────────────────────────────────────────────────────────────────
// HTML generators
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
    .card{background:#161616;border:1px solid #2a2a2a;border-radius:16px;padding:40px;max-width:520px;width:90%;text-align:center;box-shadow:0 8px 40px rgba(0,0,0,.5)}
    h1{font-size:2rem;background:linear-gradient(135deg,#f0c040,#f08020);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:8px}
    .sub{color:#888;margin-bottom:28px;font-size:.95rem}
    .status{display:inline-flex;align-items:center;gap:8px;background:#1a1a1a;border:1px solid #2a2a2a;border-radius:30px;padding:8px 18px;margin-bottom:28px;font-size:.88rem}
    .dot{width:10px;height:10px;border-radius:50%;background:#f0c040;animation:pulse 1.5s infinite}
    @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
    .btn{display:inline-block;padding:13px 32px;background:linear-gradient(135deg,#f0c040,#f08020);color:#000;font-weight:700;border-radius:8px;text-decoration:none;font-size:1rem;transition:opacity .2s}
    .btn:hover{opacity:.85}
    .links{margin-top:24px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
    .link{color:#888;text-decoration:none;font-size:.85rem;border:1px solid #2a2a2a;padding:6px 14px;border-radius:20px;transition:border-color .2s}
    .link:hover{border-color:#f0c040;color:#f0c040}
    footer{margin-top:32px;color:#555;font-size:.78rem}
  </style>
</head>
<body>
<div class="card">
  <h1>⚡ NovaSpark Mini</h1>
  <p class="sub">WhatsApp MD Bot · Powered by Baileys · By Dev-Ntando</p>
  <div class="status"><span class="dot"></span> Server is running</div>
  <br/>
  <a href="/pair" class="btn">🔗 Pair Your WhatsApp</a>
  <div class="links">
    <a href="/api/status" class="link">📊 Bot Status</a>
    <a href="/health"    class="link">🏥 Health</a>
  </div>
  <footer>NovaSpark Mini v${config.botVersion} — github.com/dev-modder/NovaSpark-Mini</footer>
</div>
</body>
</html>`;
}

function pairingHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>⚡ Pair WhatsApp — NovaSpark Mini</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',system-ui,sans-serif;background:#0d0d0d;color:#e0e0e0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
    .card{background:#161616;border:1px solid #2a2a2a;border-radius:16px;padding:40px;max-width:540px;width:100%;box-shadow:0 8px 40px rgba(0,0,0,.5)}
    h1{font-size:1.6rem;background:linear-gradient(135deg,#f0c040,#f08020);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:6px}
    .sub{color:#777;font-size:.88rem;margin-bottom:24px}
    label{display:block;margin-bottom:6px;font-size:.88rem;color:#aaa}
    input{width:100%;padding:12px 14px;background:#111;border:1px solid #2a2a2a;border-radius:8px;color:#fff;font-size:1rem;outline:none;transition:border-color .2s}
    input:focus{border-color:#f0c040}
    .hint{font-size:.78rem;color:#555;margin-top:4px;margin-bottom:18px}
    .btn{width:100%;padding:13px;background:linear-gradient(135deg,#f0c040,#f08020);color:#000;font-weight:700;border:none;border-radius:8px;font-size:1rem;cursor:pointer;transition:opacity .2s;margin-top:4px}
    .btn:hover{opacity:.85}
    .btn:disabled{opacity:.5;cursor:not-allowed}
    #result{margin-top:24px;display:none}
    .step{background:#111;border:1px solid #2a2a2a;border-radius:10px;padding:16px;margin-bottom:12px}
    .step-title{font-weight:700;color:#f0c040;margin-bottom:6px;font-size:.92rem}
    .code-box{font-family:monospace;font-size:2rem;letter-spacing:.3em;text-align:center;color:#fff;background:#1a1a1a;border:1px solid #f0c040;border-radius:8px;padding:14px;margin:10px 0;user-select:all}
    .session-box{font-family:monospace;font-size:.72rem;word-break:break-all;background:#1a1a1a;border:1px solid #2a2a2a;border-radius:8px;padding:12px;color:#bbb;max-height:100px;overflow:auto;margin:8px 0}
    .copy-btn{padding:8px 18px;background:#1a1a1a;border:1px solid #2a2a2a;color:#f0c040;border-radius:6px;cursor:pointer;font-size:.82rem;transition:border-color .2s}
    .copy-btn:hover{border-color:#f0c040}
    .error{color:#ff6b6b;background:#1a0000;border:1px solid #400;border-radius:8px;padding:12px;font-size:.88rem;margin-top:16px}
    .loading{text-align:center;color:#888;padding:16px;font-size:.9rem}
    .spinner{display:inline-block;width:20px;height:20px;border:2px solid #333;border-top-color:#f0c040;border-radius:50%;animation:spin .8s linear infinite;vertical-align:middle;margin-right:8px}
    @keyframes spin{to{transform:rotate(360deg)}}
    .steps-list{padding-left:0;list-style:none;counter-reset:step}
    .steps-list li{counter-increment:step;padding:8px 0 8px 36px;position:relative;color:#bbb;font-size:.88rem;border-bottom:1px solid #1e1e1e}
    .steps-list li:last-child{border-bottom:none}
    .steps-list li::before{content:counter(step);position:absolute;left:0;top:8px;width:22px;height:22px;background:#f0c04020;border:1px solid #f0c040;border-radius:50%;text-align:center;line-height:20px;font-size:.75rem;color:#f0c040;font-weight:700}
    a.back{display:inline-block;margin-top:20px;color:#777;text-decoration:none;font-size:.85rem}
    a.back:hover{color:#f0c040}
  </style>
</head>
<body>
<div class="card">
  <h1>🔗 Pair Your WhatsApp</h1>
  <p class="sub">Generate your SESSION_ID to connect the bot. No QR code needed.</p>

  <label for="phone">WhatsApp Number (with country code, no + or spaces)</label>
  <input id="phone" type="tel" placeholder="e.g. 263786831091" autocomplete="off"/>
  <p class="hint">Example: 263786831091 (Zimbabwe) · 27821234567 (South Africa) · 16505551234 (USA)</p>

  <button class="btn" id="pairBtn" onclick="startPairing()">⚡ Generate Pairing Code</button>

  <div id="result"></div>
  <a href="/" class="back">← Back to home</a>
</div>

<script>
async function startPairing() {
  const phone = document.getElementById('phone').value.replace(/\D/g,'');
  const res   = document.getElementById('result');
  const btn   = document.getElementById('pairBtn');

  if (!phone || phone.length < 7) {
    res.style.display='block';
    res.innerHTML='<div class="error">⚠️ Please enter a valid phone number with country code.</div>';
    return;
  }

  btn.disabled = true;
  res.style.display='block';
  res.innerHTML='<div class="loading"><span class="spinner"></span>Requesting pairing code… (up to 10 s)</div>';

  try {
    const r = await fetch('/api/pair', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ phone }),
    });
    const data = await r.json();

    if (!r.ok) {
      res.innerHTML='<div class="error">⚠️ '+(data.error||'Unknown error')+'</div>';
      btn.disabled=false;
      return;
    }

    const { code, sessionID } = data;

    res.innerHTML = \`
<div class="step">
  <div class="step-title">Step 1 — Enter this code in WhatsApp</div>
  <ol class="steps-list">
    <li>Open WhatsApp on your phone</li>
    <li>Go to <strong>Settings → Linked Devices → Link a Device</strong></li>
    <li>Tap <strong>"Link with phone number instead"</strong></li>
    <li>Enter the 8-digit code below:</li>
  </ol>
  <div class="code-box" id="codeBox">\${code || '— loading —'}</div>
  \${code ? '<p style="text-align:center;color:#888;font-size:.8rem">Code expires in ~60 seconds</p>' : ''}
</div>

\${sessionID ? \`
<div class="step">
  <div class="step-title">Step 2 — Copy your SESSION_ID</div>
  <p style="color:#888;font-size:.82rem;margin-bottom:6px">After WhatsApp links, copy this value and set it as your <code>SESSION_ID</code> environment variable on Render.</p>
  <div class="session-box" id="sessionBox">\${sessionID}</div>
  <button class="copy-btn" onclick="copySession()">📋 Copy SESSION_ID</button>
</div>

<div class="step">
  <div class="step-title">Step 3 — Set on Render</div>
  <ol class="steps-list">
    <li>Go to your Render service → <strong>Environment</strong></li>
    <li>Add variable: <code>SESSION_ID</code> = paste the value above</li>
    <li>Click <strong>Save Changes</strong> — Render auto-restarts the bot</li>
    <li>Bot will come online automatically ✅</li>
  </ol>
</div>\` : '<div class="loading"><span class="spinner"></span>Waiting for WhatsApp confirmation… (scan or enter code)</div>'}
\`;

    // Poll for SESSION_ID if not yet available
    if (!sessionID) {
      pollForSession(phone, 0);
    }

  } catch(e) {
    res.innerHTML='<div class="error">⚠️ Network error: '+e.message+'</div>';
    btn.disabled=false;
  }
}

async function pollForSession(phone, attempt) {
  if (attempt > 60) return; // 5 min max
  await new Promise(r=>setTimeout(r,5000));
  try {
    const r    = await fetch('/api/pair/status?phone='+encodeURIComponent(phone));
    const data = await r.json();
    if (data.sessionID) {
      document.getElementById('result').querySelector('.loading').outerHTML = \`
<div class="step">
  <div class="step-title">✅ Paired Successfully!</div>
  <p style="color:#888;font-size:.82rem;margin-bottom:6px">Copy this SESSION_ID and add it to your Render environment variables.</p>
  <div class="session-box" id="sessionBox">\${data.sessionID}</div>
  <button class="copy-btn" onclick="copySession()">📋 Copy SESSION_ID</button>
</div>
<div class="step">
  <div class="step-title">Next — Set on Render</div>
  <ol class="steps-list">
    <li>Go to your Render service → <strong>Environment</strong></li>
    <li>Add: <code>SESSION_ID</code> = paste the value</li>
    <li>Save → Render restarts bot automatically ✅</li>
  </ol>
</div>\`;
    } else {
      pollForSession(phone, attempt + 1);
    }
  } catch { pollForSession(phone, attempt + 1); }
}

function copySession() {
  const text = document.getElementById('sessionBox').textContent.trim();
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.querySelector('.copy-btn');
    btn.textContent = '✅ Copied!';
    setTimeout(() => btn.textContent = '📋 Copy SESSION_ID', 2000);
  });
}
</script>
</body>
</html>`;
}

// ── Pairing status poll endpoint ──────────────────────────────────────────────
app.get('/api/pair/status', async (req, res) => {
  const phone = String(req.query.phone || '').replace(/\D/g, '');
  if (!phone) return res.json({ sessionID: null });

  const session = activePairingSessions.get(phone);
  if (!session) return res.json({ sessionID: null });

  try {
    const result = await Promise.race([
      session.promise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 500)),
    ]);
    res.json({ sessionID: result.sessionID });
  } catch {
    res.json({ sessionID: null });
  }
});

// ── POST /api/pair — rewritten to return code immediately ─────────────────────
// (We override the route above so we need to re-export start)
function startServer() {
  const port = config.port;
  app.listen(port, () => {
    console.log(`🌐 Web server running on port ${port}`);
    console.log(`   → http://localhost:${port}`);
    console.log(`   → http://localhost:${port}/pair  (pairing UI)`);
  });
}

module.exports = { startServer, app };

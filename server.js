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

// ── POST /api/qr/start — start a new QR session, returns a token ─────────────
// No phone number needed. The token is used to poll /api/qr/poll?token=...
app.post('/api/qr/start', async (req, res) => {
  const sm = require('./sessionManager');
  const { token } = sm.startQRSession();
  res.json({ token });
});

// ── GET /api/qr/poll?token=<token> — returns QR image or connected status ────
app.get('/api/qr/poll', async (req, res) => {
  const sm    = require('./sessionManager');
  const token = String(req.query.token || '').trim();
  if (!token) return res.status(400).json({ error: 'Missing token' });

  const inst = sm.getQRSession(token);
  if (!inst)  return res.status(404).json({ error: 'Session not found. Please start a new QR session.' });

  if (inst.connected) return res.json({ connected: true, number: inst.number });

  // Wait up to 55 s for the QR to appear
  if (!inst.qr) {
    const deadline = Date.now() + 55000;
    await new Promise(resolve => {
      const tick = setInterval(() => {
        if (inst.qr || inst.connected || Date.now() > deadline) { clearInterval(tick); resolve(); }
      }, 400);
    });
  }

  if (inst.connected) return res.json({ connected: true, number: inst.number });
  if (!inst.qr)       return res.json({ qr: null, connected: false, waiting: true });

  // Discard stale QRs (>18 s) — WA expires them at ~20 s
  const qrAge = inst.qrAt ? Date.now() - inst.qrAt : 0;
  if (qrAge > 18000) return res.json({ qr: null, connected: false, waiting: true });

  try {
    const QRCode  = require('qrcode');
    const dataUrl = await QRCode.toDataURL(inst.qr, { width: 300, margin: 2 });
    res.json({ qr: dataUrl, connected: false, expiresIn: Math.max(0, 20000 - qrAge) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Legacy GET /api/qr?phone= — kept for backward compat ─────────────────────
app.get('/api/qr', async (req, res) => {
  const sm    = require('./sessionManager');
  const phone = String(req.query.phone || '').replace(/\D/g, '');
  if (!phone || phone.length < 7)
    return res.status(400).json({ error: 'Phone number required.' });

  let inst = sm.getBot(phone);
  if (inst && inst.connected) return res.json({ connected: true, qr: null });
  if (!inst || inst.destroyed) inst = await sm.startBotForPhone(phone);

  if (!inst.qr && !inst.connected) {
    const deadline = Date.now() + 55000;
    await new Promise(resolve => {
      const tick = setInterval(() => {
        if (inst.qr || inst.connected || Date.now() > deadline) { clearInterval(tick); resolve(); }
      }, 400);
    });
  }

  if (inst.connected) return res.json({ connected: true, qr: null });
  if (!inst.qr)       return res.json({ qr: null, connected: false, waiting: true, retryAfter: 5 });

  const qrAge = inst.qrAt ? Date.now() - inst.qrAt : 0;
  if (qrAge > 18000) return res.json({ qr: null, connected: false, waiting: true, retryAfter: 3 });

  try {
    const QRCode  = require('qrcode');
    const dataUrl = await QRCode.toDataURL(inst.qr, { width: 300, margin: 2 });
    res.json({ qr: dataUrl, connected: false });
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
  <title>⚡ NovaSpark Mini</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet"/>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    :root{
      --bg:#080810;--surface:#0f0f1a;--card:#13131f;--border:#1e1e30;
      --gold:#f5c542;--amber:#f09030;--green:#22c55e;--red:#ef4444;
      --text:#e8e8f0;--muted:#6b6b80;--subtle:#2a2a3a;
    }
    body{font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;overflow-x:hidden}

    /* ── Background glow ── */
    body::before{content:'';position:fixed;top:-200px;left:50%;transform:translateX(-50%);width:700px;height:700px;background:radial-gradient(circle,rgba(245,197,66,.07) 0%,transparent 70%);pointer-events:none;z-index:0}

    /* ── Hero ── */
    .hero{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:60px 24px 40px;text-align:center}
    .logo-ring{width:80px;height:80px;border-radius:50%;background:linear-gradient(135deg,var(--gold),var(--amber));display:flex;align-items:center;justify-content:center;font-size:2rem;margin-bottom:24px;box-shadow:0 0 40px rgba(245,197,66,.25),0 0 80px rgba(245,197,66,.1)}
    .hero h1{font-size:clamp(2rem,5vw,3rem);font-weight:800;background:linear-gradient(135deg,var(--gold) 0%,var(--amber) 60%,#e07020 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;line-height:1.1;margin-bottom:10px}
    .hero .tagline{color:var(--muted);font-size:1rem;margin-bottom:24px;max-width:420px;line-height:1.6}
    .version-chip{display:inline-flex;align-items:center;gap:6px;background:var(--subtle);border:1px solid var(--border);border-radius:100px;padding:5px 14px;font-size:.76rem;color:var(--muted);font-family:'JetBrains Mono',monospace;margin-bottom:36px}
    .version-chip .dot{width:7px;height:7px;border-radius:50%;background:var(--green);animation:pulse 2s infinite}
    @keyframes pulse{0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(34,197,94,.4)}50%{opacity:.8;box-shadow:0 0 0 6px rgba(34,197,94,0)}}

    /* ── Stats row ── */
    .stats{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-bottom:40px;width:100%;max-width:480px}
    .stat{flex:1;min-width:110px;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px 12px;text-align:center;transition:border-color .2s}
    .stat:hover{border-color:var(--subtle)}
    .stat-val{font-size:1.6rem;font-weight:700;color:var(--gold);font-family:'JetBrains Mono',monospace;line-height:1}
    .stat-lbl{font-size:.7rem;color:var(--muted);margin-top:5px;text-transform:uppercase;letter-spacing:.06em}

    /* ── Sessions card ── */
    .sessions-wrap{width:100%;max-width:520px;margin:0 auto 32px;position:relative;z-index:1}
    .sessions-card{background:var(--card);border:1px solid var(--border);border-radius:16px;overflow:hidden}
    .sessions-header{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid var(--border)}
    .sessions-header span{font-size:.8rem;color:var(--muted);font-weight:500}
    .sessions-header .count{font-family:'JetBrains Mono',monospace;font-size:.78rem;background:var(--subtle);border-radius:20px;padding:3px 10px;color:var(--text)}
    .session-row{display:flex;align-items:center;gap:12px;padding:12px 18px;border-bottom:1px solid rgba(30,30,48,.7);transition:background .15s}
    .session-row:last-child{border-bottom:none}
    .session-row:hover{background:rgba(255,255,255,.02)}
    .session-icon{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,var(--subtle),#1a1a2e);display:flex;align-items:center;justify-content:center;font-size:.9rem;flex-shrink:0}
    .session-info{flex:1;min-width:0}
    .session-num{font-family:'JetBrains Mono',monospace;font-size:.84rem;color:var(--text)}
    .session-up{font-size:.7rem;color:var(--muted);margin-top:2px}
    .session-badge{font-size:.72rem;padding:4px 10px;border-radius:100px;font-weight:600;white-space:nowrap}
    .badge-on{background:rgba(34,197,94,.12);color:var(--green);border:1px solid rgba(34,197,94,.2)}
    .badge-off{background:rgba(239,68,68,.1);color:var(--red);border:1px solid rgba(239,68,68,.15)}
    .empty-row{padding:28px;text-align:center;color:var(--muted);font-size:.85rem}

    /* ── CTA ── */
    .cta-wrap{width:100%;max-width:520px;margin:0 auto;padding:0 0 20px;position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:12px}
    .btn-main{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:15px 28px;background:linear-gradient(135deg,var(--gold),var(--amber));color:#000;font-weight:700;border-radius:12px;text-decoration:none;font-size:1rem;transition:all .2s;box-shadow:0 4px 24px rgba(245,197,66,.2)}
    .btn-main:hover{transform:translateY(-1px);box-shadow:0 8px 32px rgba(245,197,66,.3)}
    .nav-links{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
    .nav-link{color:var(--muted);text-decoration:none;font-size:.78rem;border:1px solid var(--border);padding:7px 16px;border-radius:100px;transition:all .2s}
    .nav-link:hover{border-color:var(--gold);color:var(--gold)}

    /* ── Features ── */
    .features{width:100%;max-width:520px;margin:32px auto 0;position:relative;z-index:1;padding:0 0 60px}
    .features-title{text-align:center;font-size:.7rem;text-transform:uppercase;letter-spacing:.1em;color:var(--muted);margin-bottom:16px}
    .feat-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .feat{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:14px 16px;display:flex;align-items:flex-start;gap:10px}
    .feat-icon{font-size:1.2rem;line-height:1;margin-top:1px}
    .feat-name{font-size:.82rem;font-weight:600;color:var(--text);margin-bottom:2px}
    .feat-desc{font-size:.72rem;color:var(--muted);line-height:1.4}

    footer{text-align:center;color:var(--muted);font-size:.72rem;padding:0 0 28px;position:relative;z-index:1}
    footer a{color:var(--muted);text-decoration:none}
    footer a:hover{color:var(--gold)}
  </style>
</head>
<body>

<div class="hero">
  <div class="logo-ring">⚡</div>
  <h1>NovaSpark Mini</h1>
  <p class="tagline">Multi-user WhatsApp bot server. One deploy, unlimited bots. Always on.</p>
  <div class="version-chip"><span class="dot"></span> v${config.botVersion} · Multi-User</div>

  <div class="stats">
    <div class="stat"><div class="stat-val" id="totalCount">—</div><div class="stat-lbl">Total Bots</div></div>
    <div class="stat"><div class="stat-val" id="onlineCount">—</div><div class="stat-lbl">Online</div></div>
    <div class="stat"><div class="stat-val" id="serverUp">—</div><div class="stat-lbl">Uptime</div></div>
  </div>
</div>

<div class="sessions-wrap">
  <div class="sessions-card">
    <div class="sessions-header">
      <span>📱 Active Sessions</span>
      <span class="count" id="sessionCount">loading…</span>
    </div>
    <div id="sessionsList"><div class="empty-row">Connecting to server…</div></div>
  </div>
</div>

<div class="cta-wrap">
  <a href="/pair" class="btn-main">
    <span>⚡</span>
    <span>Pair Your Number</span>
  </a>
  <div class="nav-links">
    <a href="/api/status" class="nav-link">📊 API Status</a>
    <a href="/health"     class="nav-link">🏥 Health</a>
    <a href="/admin"      class="nav-link">🔐 Admin Panel</a>
  </div>
</div>

<div class="features">
  <div class="features-title">What Nova can do</div>
  <div class="feat-grid">
    <div class="feat"><div class="feat-icon">🤖</div><div><div class="feat-name">Nova AI Chat</div><div class="feat-desc">Ask anything, get instant answers</div></div></div>
    <div class="feat"><div class="feat-icon">🎨</div><div><div class="feat-name">AI Image Gen</div><div class="feat-desc">Generate images from text prompts</div></div></div>
    <div class="feat"><div class="feat-icon">👁️</div><div><div class="feat-name">Vision AI</div><div class="feat-desc">Describe and analyse images</div></div></div>
    <div class="feat"><div class="feat-icon">🎙️</div><div><div class="feat-name">Text to Voice</div><div class="feat-desc">Convert text to voice notes</div></div></div>
    <div class="feat"><div class="feat-icon">📥</div><div><div class="feat-name">Downloader</div><div class="feat-desc">TikTok, YouTube, IG, FB, Pinterest</div></div></div>
    <div class="feat"><div class="feat-icon">🛡️</div><div><div class="feat-name">Group Tools</div><div class="feat-desc">Antilink, welcome, kick, tagall</div></div></div>
    <div class="feat"><div class="feat-icon">📝</div><div><div class="feat-name">Summarizer</div><div class="feat-desc">TLDR any long text instantly</div></div></div>
    <div class="feat"><div class="feat-icon">🔥</div><div><div class="feat-name">Roast Engine</div><div class="feat-desc">AI roasts for group banter</div></div></div>
  </div>
</div>

<footer>NovaSpark Mini v${config.botVersion} · By Dev-Ntando · <a href="https://github.com/dev-modder/NovaSpark-Mini" target="_blank">GitHub</a></footer>

<script>
function fmtUp(s){
  const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sc=s%60;
  if(h>0)return h+'h '+m+'m';
  if(m>0)return m+'m '+sc+'s';
  return sc+'s';
}
async function refresh(){
  try{
    const d=await(await fetch('/api/status')).json();
    const sess=d.sessions||[];
    const online=sess.filter(s=>s.connected);
    document.getElementById('totalCount').textContent=sess.length;
    document.getElementById('onlineCount').textContent=online.length;
    document.getElementById('serverUp').textContent=fmtUp(d.uptime||0);
    document.getElementById('sessionCount').textContent=sess.length+' bot'+(sess.length!==1?'s':'');
    const list=document.getElementById('sessionsList');
    if(!sess.length){
      list.innerHTML='<div class="empty-row">No bots paired yet — be the first! 🚀</div>';
    }else{
      list.innerHTML=sess.map(s=>\`
        <div class="session-row">
          <div class="session-icon">📱</div>
          <div class="session-info">
            <div class="session-num">\${s.maskedPhone}</div>
            <div class="session-up">⏱ \${fmtUp(s.uptime||0)}</div>
          </div>
          <span class="session-badge \${s.connected?'badge-on':'badge-off'}">\${s.connected?'● Online':'○ Offline'}</span>
        </div>\`).join('');
    }
  }catch(e){
    document.getElementById('sessionsList').innerHTML='<div class="empty-row">Could not reach server.</div>';
  }
}
refresh();setInterval(refresh,7000);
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
  <title>Pair Your Number — ${config.botName}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet"/>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    :root{--bg:#080810;--surface:#0f0f1a;--card:#13131f;--border:#1e1e30;--gold:#f5c542;--amber:#f09030;--green:#22c55e;--red:#ef4444;--text:#e8e8f0;--muted:#6b6b80;--subtle:#2a2a3a}
    body{font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px}
    body::before{content:'';position:fixed;top:-300px;left:50%;transform:translateX(-50%);width:600px;height:600px;background:radial-gradient(circle,rgba(245,197,66,.06) 0%,transparent 70%);pointer-events:none}

    .card{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:32px 28px;width:100%;max-width:440px;position:relative;z-index:1;box-shadow:0 20px 60px rgba(0,0,0,.5)}

    .card-header{text-align:center;margin-bottom:28px}
    .card-icon{width:56px;height:56px;border-radius:14px;background:linear-gradient(135deg,var(--gold),var(--amber));display:flex;align-items:center;justify-content:center;font-size:1.5rem;margin:0 auto 14px}
    .card-header h1{font-size:1.4rem;font-weight:800;background:linear-gradient(135deg,var(--gold),var(--amber));-webkit-background-clip:text;-webkit-text-fill-color:transparent}
    .card-header p{color:var(--muted);font-size:.84rem;margin-top:5px}

    /* Tabs */
    .tabs{display:flex;gap:6px;margin-bottom:24px;background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:4px}
    .tab{flex:1;padding:9px;background:none;border:none;color:var(--muted);cursor:pointer;font-size:.84rem;font-weight:500;border-radius:8px;transition:all .2s;font-family:'Inter',sans-serif}
    .tab:hover{color:var(--text)}
    .tab.active{background:var(--card);color:var(--gold);font-weight:600;box-shadow:0 1px 6px rgba(0,0,0,.3)}

    .panel{display:none}.panel.active{display:block}

    /* Form */
    label{display:block;font-size:.78rem;font-weight:500;color:var(--muted);margin-bottom:7px;text-transform:uppercase;letter-spacing:.05em}
    .input-wrap{position:relative;margin-bottom:8px}
    .input-wrap .flag{position:absolute;left:12px;top:50%;transform:translateY(-50%);font-size:1rem;pointer-events:none}
    input{width:100%;padding:12px 14px 12px 38px;background:var(--surface);border:1px solid var(--border);border-radius:10px;color:var(--text);font-size:.95rem;outline:none;transition:border-color .2s;font-family:'Inter',sans-serif}
    input:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(245,197,66,.08)}
    .hint{color:var(--muted);font-size:.72rem;margin-bottom:16px;opacity:.7}

    .btn{width:100%;padding:13px;background:linear-gradient(135deg,var(--gold),var(--amber));color:#000;border:none;border-radius:10px;font-size:.95rem;font-weight:700;cursor:pointer;transition:all .2s;font-family:'Inter',sans-serif;margin-top:4px}
    .btn:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 6px 20px rgba(245,197,66,.25)}
    .btn:disabled{opacity:.4;cursor:not-allowed;transform:none}

    /* Results */
    .box{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:20px;margin-top:16px}
    .box-title{font-weight:700;color:var(--gold);margin-bottom:12px;font-size:.9rem;display:flex;align-items:center;gap:7px}
    .steps{padding-left:18px;color:var(--muted);font-size:.82rem;line-height:2}
    .steps li{margin-bottom:2px}
    .steps strong{color:var(--text)}

    .code{font-family:'JetBrains Mono',monospace;font-size:2.2rem;font-weight:700;letter-spacing:8px;color:var(--gold);text-align:center;padding:18px;background:var(--bg);border-radius:10px;border:2px dashed rgba(245,197,66,.35);cursor:pointer;margin:14px 0 4px;transition:all .2s;user-select:all}
    .code:hover{border-color:var(--gold);background:rgba(245,197,66,.04)}
    .code-hint{color:var(--muted);font-size:.72rem;text-align:center;margin-bottom:4px}

    .qr-wrap{text-align:center;padding:16px 0 8px}
    .qr-wrap img{width:220px;height:220px;border-radius:12px;border:3px solid var(--gold);background:#fff;padding:6px;box-shadow:0 0 30px rgba(245,197,66,.15)}
    .qr-note{color:var(--muted);font-size:.73rem;text-align:center;margin-top:10px}

    .spinner{display:inline-block;width:16px;height:16px;border:2px solid var(--subtle);border-top-color:var(--gold);border-radius:50%;animation:spin .65s linear infinite;vertical-align:middle;margin-right:8px;flex-shrink:0}
    @keyframes spin{to{transform:rotate(360deg)}}
    .waiting{color:var(--muted);font-size:.84rem;padding:14px 0;display:flex;align-items:center;gap:4px}

    .success{background:rgba(34,197,94,.06);border:1px solid rgba(34,197,94,.2);border-radius:12px;padding:24px;text-align:center;margin-top:16px}
    .success .s-icon{font-size:2.5rem;margin-bottom:10px}
    .success h2{color:var(--green);font-size:1.1rem;margin-bottom:6px}
    .success p{color:var(--muted);font-size:.83rem;line-height:1.6}
    .success strong{color:var(--text)}

    .err{background:rgba(239,68,68,.06);border:1px solid rgba(239,68,68,.2);border-radius:10px;padding:13px 14px;color:#fca5a5;font-size:.83rem;margin-top:12px;line-height:1.5}

    .back{display:flex;align-items:center;justify-content:center;gap:5px;margin-top:20px;color:var(--muted);font-size:.78rem;text-decoration:none;transition:color .2s}
    .back:hover{color:var(--gold)}

    .qr-info{color:var(--muted);font-size:.83rem;margin-bottom:16px;line-height:1.6;text-align:center}
    .qr-info small{display:block;margin-top:4px;font-size:.73rem;opacity:.6}
  </style>
</head>
<body>
<div class="card">
  <div class="card-header">
    <div class="card-icon">⚡</div>
    <h1>${config.botName}</h1>
    <p>Link your WhatsApp number to activate your bot</p>
  </div>

  <div class="tabs">
    <button class="tab active" id="tab-pair-btn" onclick="showPanel('pair')">📱 Pairing Code</button>
    <button class="tab"        id="tab-qr-btn"   onclick="showPanel('qr')">📷 QR Code</button>
  </div>

  <!-- ── Pairing Code Panel ───────────────────────────────────────────────── -->
  <div class="panel active" id="panel-pair">
    <label>Phone number (country code + number, no +)</label>
    <div class="input-wrap">
      <span class="flag">📱</span>
      <input id="pair-phone" type="tel" placeholder="e.g. 263771629199" inputmode="numeric"/>
    </div>
    <p class="hint">🇿🇼 263… · 🇿🇦 27… · 🇺🇸 1… · 🇬🇧 44… · 🇳🇬 234…</p>
    <button class="btn" id="pair-btn" onclick="doPair()">⚡ Get Pairing Code</button>
    <div id="pair-result"></div>
  </div>

  <!-- ── QR Code Panel ────────────────────────────────────────────────────── -->
  <div class="panel" id="panel-qr">
    <p class="qr-info">
      No phone number needed — just scan with WhatsApp camera.
      <small>WhatsApp → Settings → Linked Devices → Link a Device</small>
    </p>
    <button class="btn" id="qr-btn" onclick="doQR()">📷 Generate QR Code</button>
    <div id="qr-result"></div>
  </div>

  <a href="/" class="back">← Back to home</a>
</div>

<script>
// ── Tab switching ─────────────────────────────────────────────────────────────
function showPanel(name) {
  ['pair','qr'].forEach(n => {
    document.getElementById('panel-' + n).classList.toggle('active', n === name);
    document.getElementById('tab-' + n + '-btn').classList.toggle('active', n === name);
  });
  if (name !== 'qr') { clearTimeout(_qrTimer); _qrToken = null; }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function html(id, content) { const el = document.getElementById(id); if (el) el.innerHTML = content; }
function err(id, msg)  { html(id, '<div class="err">⚠️ ' + msg + '</div>'); }
function wait(id, msg) { html(id, '<div class="waiting"><span class="spinner"></span><span>' + msg + '</span></div>'); }
function success(id, number) {
  html(id, '<div class="success"><div class="s-icon">✅</div><h2>Bot is Live!</h2>' +
    (number ? '<p>Connected as <strong>+' + number + '</strong></p>' : '') +
    '<p style="margin-top:8px">Your bot is online and ready. Type <strong>.menu</strong> in WhatsApp to get started.</p></div>');
}

// ── PAIRING CODE ──────────────────────────────────────────────────────────────
let _pairPoll = null;

async function doPair() {
  const phone = document.getElementById('pair-phone').value.replace(/\D/g,'');
  if (!phone || phone.length < 7) { err('pair-result','Enter a valid phone number with country code (no +).'); return; }

  document.getElementById('pair-btn').disabled = true;
  wait('pair-result', 'Requesting code… this can take up to 60 s on first pair.');

  try {
    const r    = await fetch('/api/pair', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ phone }) });
    const data = await r.json();

    if (!r.ok) {
      document.getElementById('pair-btn').disabled = false;
      err('pair-result', data.error || 'Unknown error.');
      return;
    }

    html('pair-result', '<div class="box">' +
      '<div class="box-title">📋 Enter this code in WhatsApp</div>' +
      '<ol class="steps"><li>Open <strong>WhatsApp</strong> on your phone</li>' +
      '<li>Go to <strong>Settings → Linked Devices → Link a Device</strong></li>' +
      '<li>Tap <strong>"Link with phone number instead"</strong></li>' +
      '<li>Enter the code below — tap to copy:</li></ol>' +
      '<div class="code" onclick="copyCode(this)" title="Tap to copy">' + data.code + '</div>' +
      '<p class="code-hint">⏱ Expires in ~60 seconds</p></div>' +
      '<div id="pair-wait"><div class="waiting"><span class="spinner"></span><span>Waiting for WhatsApp to confirm…</span></div></div>');

    _pairPoll = setInterval(async () => {
      try {
        const d = await (await fetch('/api/pair/connected?phone=' + phone)).json();
        if (d.connected) { clearInterval(_pairPoll); success('pair-result', d.number); }
      } catch {}
    }, 2500);
  } catch (e) {
    document.getElementById('pair-btn').disabled = false;
    err('pair-result', 'Network error: ' + e.message);
  }
}

function copyCode(el) {
  navigator.clipboard.writeText(el.textContent.trim()).then(() => {
    const orig = el.textContent;
    el.textContent = 'COPIED!';
    el.style.color = '#4caf50';
    setTimeout(() => { el.textContent = orig; el.style.color = '#f0c040'; }, 1500);
  });
}

// ── QR CODE ───────────────────────────────────────────────────────────────────
let _qrToken = null;
let _qrTimer = null;
let _qrConnPoll = null;

async function doQR() {
  document.getElementById('qr-btn').disabled = true;
  wait('qr-result', 'Starting WhatsApp session…');

  try {
    const r = await fetch('/api/qr/start', { method: 'POST' });
    const d = await r.json();
    _qrToken = d.token;
    pollQR();
  } catch (e) {
    document.getElementById('qr-btn').disabled = false;
    err('qr-result', 'Failed to start session: ' + e.message);
  }
}

async function pollQR() {
  if (!_qrToken) return;
  try {
    const d = await (await fetch('/api/qr/poll?token=' + _qrToken)).json();

    if (d.connected) {
      clearTimeout(_qrTimer);
      clearInterval(_qrConnPoll);
      document.getElementById('qr-btn').disabled = false;
      success('qr-result', d.number);
      return;
    }

    if (d.qr) {
      html('qr-result',
        '<div class="box"><div class="box-title">Scan with WhatsApp</div>' +
        '<ol class="steps"><li>Open WhatsApp on your phone</li>' +
        '<li>Go to <strong>Settings → Linked Devices → Link a Device</strong></li>' +
        '<li>Point camera at the QR code below</li></ol>' +
        '<div class="qr-wrap"><img src="' + d.qr + '" alt="QR Code"/></div>' +
        '<p class="qr-note">QR refreshes automatically every 18 s</p></div>' +
        '<div id="qr-wait"><div class="waiting"><span class="spinner"></span>Waiting for scan…</div></div>');

      // Auto-refresh QR before it expires
      clearTimeout(_qrTimer);
      const refreshIn = d.expiresIn ? Math.max(d.expiresIn - 2000, 3000) : 16000;
      _qrTimer = setTimeout(pollQR, refreshIn);

      // Also poll for connection confirmation
      if (!_qrConnPoll) {
        _qrConnPoll = setInterval(async () => {
          try {
            const c = await (await fetch('/api/qr/poll?token=' + _qrToken)).json();
            if (c.connected) {
              clearTimeout(_qrTimer);
              clearInterval(_qrConnPoll);
              _qrConnPoll = null;
              document.getElementById('qr-btn').disabled = false;
              success('qr-result', c.number);
            }
          } catch {}
        }, 2500);
      }
      return;
    }

    // No QR yet — keep waiting
    wait('qr-result', 'Connecting to WhatsApp… please wait.');
    clearTimeout(_qrTimer);
    _qrTimer = setTimeout(pollQR, 3000);

  } catch (e) {
    err('qr-result', 'Error: ' + e.message);
    document.getElementById('qr-btn').disabled = false;
  }
}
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
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"/>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    :root{--bg:#080810;--card:#13131f;--border:#1e1e30;--gold:#f5c542;--amber:#f09030;--red:#ef4444;--text:#e8e8f0;--muted:#6b6b80;--surface:#0f0f1a}
    body{font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
    body::before{content:'';position:fixed;top:-200px;left:50%;transform:translateX(-50%);width:500px;height:500px;background:radial-gradient(circle,rgba(245,197,66,.05) 0%,transparent 70%);pointer-events:none}
    .card{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:40px 36px;max-width:400px;width:100%;box-shadow:0 24px 64px rgba(0,0,0,.6);position:relative;z-index:1}
    .top{text-align:center;margin-bottom:32px}
    .lock{width:60px;height:60px;border-radius:16px;background:linear-gradient(135deg,var(--gold),var(--amber));display:flex;align-items:center;justify-content:center;font-size:1.6rem;margin:0 auto 16px;box-shadow:0 8px 24px rgba(245,197,66,.2)}
    .top h1{font-size:1.5rem;font-weight:800;background:linear-gradient(135deg,var(--gold),var(--amber));-webkit-background-clip:text;-webkit-text-fill-color:transparent}
    .top p{color:var(--muted);font-size:.82rem;margin-top:5px}
    .chip{display:inline-flex;align-items:center;gap:5px;background:var(--surface);border:1px solid var(--border);border-radius:100px;padding:5px 13px;font-size:.73rem;color:var(--muted);margin-top:12px}
    label{display:block;font-size:.75rem;font-weight:600;color:var(--muted);margin-bottom:7px;margin-top:20px;text-transform:uppercase;letter-spacing:.06em}
    .input-wrap{position:relative}
    .input-wrap .ico{position:absolute;left:12px;top:50%;transform:translateY(-50%);font-size:.9rem;opacity:.5}
    input{width:100%;padding:12px 14px 12px 36px;background:var(--surface);border:1px solid var(--border);border-radius:10px;color:var(--text);font-size:.92rem;outline:none;transition:border-color .2s;font-family:'Inter',sans-serif}
    input:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(245,197,66,.08)}
    .btn{width:100%;margin-top:26px;padding:13px;background:linear-gradient(135deg,var(--gold),var(--amber));color:#000;font-weight:700;border:none;border-radius:10px;font-size:.95rem;cursor:pointer;transition:all .2s;font-family:'Inter',sans-serif;letter-spacing:.02em}
    .btn:hover{transform:translateY(-1px);box-shadow:0 6px 20px rgba(245,197,66,.25)}
    .error{background:rgba(239,68,68,.06);border:1px solid rgba(239,68,68,.2);border-radius:10px;padding:12px 14px;color:#fca5a5;font-size:.82rem;margin-top:16px;display:flex;align-items:center;gap:8px}
    footer{text-align:center;margin-top:24px;color:var(--muted);font-size:.7rem;opacity:.5}
    a.back{display:block;text-align:center;margin-top:16px;color:var(--muted);font-size:.75rem;text-decoration:none;transition:color .2s}
    a.back:hover{color:var(--gold)}
  </style>
</head>
<body>
<div class="card">
  <div class="top">
    <div class="lock">🔐</div>
    <h1>Admin Panel</h1>
    <p>NovaSpark Mini v${config.botVersion}</p>
    <div class="chip">🛡️ Restricted access</div>
  </div>
  <form method="POST" action="/admin/login">
    <input type="hidden" name="next" value="${next}"/>
    <label for="username">Username</label>
    <div class="input-wrap">
      <span class="ico">👤</span>
      <input id="username" name="username" type="text" placeholder="Enter username" autocomplete="username" required/>
    </div>
    <label for="password">Password</label>
    <div class="input-wrap">
      <span class="ico">🔑</span>
      <input id="password" name="password" type="password" placeholder="Enter password" autocomplete="current-password" required/>
    </div>
    ${errorMsg ? `<div class="error">⚠️ ${errorMsg}</div>` : ''}
    <button type="submit" class="btn">Sign In →</button>
  </form>
  <a href="/" class="back">← Back to home</a>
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
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet"/>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    :root{--bg:#080810;--surface:#0f0f1a;--card:#13131f;--border:#1e1e30;--gold:#f5c542;--amber:#f09030;--green:#22c55e;--red:#ef4444;--text:#e8e8f0;--muted:#6b6b80;--subtle:#2a2a3a}
    body{font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--text);min-height:100vh}
    nav{background:var(--card);border-bottom:1px solid var(--border);padding:13px 24px;display:flex;align-items:center;justify-content:space-between;gap:12px;position:sticky;top:0;z-index:100;backdrop-filter:blur(12px)}
    .nav-brand{font-size:1rem;font-weight:800;background:linear-gradient(135deg,var(--gold),var(--amber));-webkit-background-clip:text;-webkit-text-fill-color:transparent;display:flex;align-items:center;gap:7px}
    .nav-user{color:var(--muted);font-size:.78rem;font-family:'JetBrains Mono',monospace}
    .logout-btn{background:none;border:1px solid var(--border);color:var(--muted);border-radius:8px;padding:6px 14px;cursor:pointer;font-size:.78rem;transition:all .2s;font-family:'Inter',sans-serif}
    .logout-btn:hover{border-color:var(--red);color:var(--red)}
    main{max-width:960px;margin:0 auto;padding:28px 16px}
    /* Tabs */
    .tabs{display:flex;gap:2px;margin-bottom:28px;border-bottom:1px solid var(--border);padding-bottom:0;overflow-x:auto}
    .tab{padding:10px 16px;background:none;border:none;color:var(--muted);cursor:pointer;font-size:.84rem;font-weight:500;border-bottom:2px solid transparent;transition:all .2s;white-space:nowrap;font-family:'Inter',sans-serif}
    .tab:hover{color:var(--text)}
    .tab.active{color:var(--gold);border-bottom-color:var(--gold);font-weight:600}
    .panel{display:none}.panel.active{display:block}
    /* Section heading */
    h2{font-size:1rem;color:var(--text);margin-bottom:16px;display:flex;align-items:center;gap:8px;font-weight:700}
    /* Stat grid */
    .stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:20px}
    .stat{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:16px}
    .stat-label{font-size:.68rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-bottom:6px;font-weight:600}
    .stat-value{font-size:1.4rem;font-weight:700;color:var(--gold);font-family:'JetBrains Mono',monospace}
    .stat-value.green{color:var(--green)}.stat-value.red{color:var(--red)}.stat-value.muted{color:var(--muted);font-size:1rem}
    /* Cards */
    .card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px;margin-bottom:14px}
    .card-title{font-size:.92rem;font-weight:700;margin-bottom:6px;display:flex;align-items:center;gap:8px}
    .card-desc{color:var(--muted);font-size:.78rem;margin-bottom:16px;line-height:1.6}
    /* Toggle row */
    .toggle-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
    /* Toggle switch */
    .switch{position:relative;display:inline-block;width:50px;height:26px;flex-shrink:0}
    .switch input{opacity:0;width:0;height:0}
    .slider{position:absolute;cursor:pointer;top:0;left:0;right:0;bottom:0;background:var(--subtle);border-radius:26px;transition:.3s}
    .slider:before{position:absolute;content:"";height:20px;width:20px;left:3px;bottom:3px;background:var(--muted);border-radius:50%;transition:.3s}
    input:checked + .slider{background:linear-gradient(135deg,var(--gold),var(--amber))}
    input:checked + .slider:before{transform:translateX(24px);background:#fff}
    /* Status dot */
    .dot{width:9px;height:9px;border-radius:50%;display:inline-block;flex-shrink:0}
    .dot.on{background:var(--red);box-shadow:0 0 6px rgba(239,68,68,.5)}.dot.off{background:var(--green);box-shadow:0 0 6px rgba(34,197,94,.5)}
    /* Text input row */
    .input-row{display:flex;gap:8px;margin-top:10px}
    .input-row input{flex:1;padding:10px 12px;background:var(--surface);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:.86rem;outline:none;transition:border-color .2s;font-family:'Inter',sans-serif}
    .input-row input:focus{border-color:var(--gold)}
    .btn-sm{padding:9px 15px;font-size:.8rem;font-weight:600;border:none;border-radius:8px;cursor:pointer;transition:opacity .2s;white-space:nowrap;font-family:'Inter',sans-serif}
    .btn-green{background:var(--green);color:#000}.btn-red{background:var(--red);color:#fff}
    .btn-sm:hover{opacity:.82}
    /* Tag list */
    .tag-list{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px;min-height:24px}
    .tag{background:var(--surface);border:1px solid var(--border);border-radius:100px;padding:5px 12px;font-size:.74rem;color:var(--muted);display:flex;align-items:center;gap:6px}
    .tag button{background:none;border:none;color:var(--muted);cursor:pointer;font-size:.8rem;padding:0;transition:color .2s}
    .tag button:hover{color:var(--red)}
    /* Range + number */
    .range-row{display:flex;align-items:center;gap:12px;margin-top:10px}
    .range-row input[type=range]{flex:1;accent-color:var(--gold)}
    .range-val{width:40px;text-align:center;color:var(--gold);font-weight:700;font-size:.92rem;font-family:'JetBrains Mono',monospace}
    /* Schedule */
    .hour-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px}
    .hour-row label{color:var(--muted);font-size:.8rem;white-space:nowrap}
    .hour-row input[type=number]{width:70px;padding:8px;background:var(--surface);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:.86rem;outline:none;text-align:center;font-family:'JetBrains Mono',monospace}
    .hour-row input:focus{border-color:var(--gold)}
    /* Save button */
    .save-btn{margin-top:14px;padding:10px 22px;background:linear-gradient(135deg,var(--gold),var(--amber));color:#000;font-weight:700;border:none;border-radius:8px;cursor:pointer;font-size:.86rem;transition:all .2s;font-family:'Inter',sans-serif}
    .save-btn:hover{transform:translateY(-1px);box-shadow:0 4px 14px rgba(245,197,66,.2)}
    .del-btn{padding:5px 12px;background:rgba(239,68,68,.08);border:1px solid rgba(239,68,68,.2);color:#fca5a5;border-radius:6px;cursor:pointer;font-size:.76rem;transition:all .2s;font-family:'Inter',sans-serif}
    .del-btn:hover{background:rgba(239,68,68,.15);border-color:var(--red)}
    /* Feedback */
    .feedback{font-size:.78rem;margin-top:8px;min-height:18px;color:var(--green)}
    .feedback.err{color:var(--red)}
    /* Quick links */
    .qlinks{display:flex;flex-wrap:wrap;gap:8px}
    .qlink{background:var(--card);border:1px solid var(--border);border-radius:8px;padding:8px 14px;color:var(--muted);text-decoration:none;font-size:.78rem;transition:all .2s}
    .qlink:hover{border-color:var(--gold);color:var(--gold)}
    /* Sessions table */
    table{width:100%;border-collapse:collapse;font-size:.82rem}
    th{text-align:left;padding:10px 12px;color:var(--muted);font-weight:600;font-size:.7rem;text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid var(--border)}
    td{padding:12px 12px;border-bottom:1px solid rgba(30,30,48,.5);vertical-align:middle}
    tr:last-child td{border-bottom:none}
    tr:hover td{background:rgba(255,255,255,.015)}
    code{font-family:'JetBrains Mono',monospace;color:var(--gold);font-size:.85em}
    footer{text-align:center;color:var(--muted);font-size:.7rem;padding:20px;opacity:.4}
    @media(max-width:500px){.tab{font-size:.78rem;padding:8px 10px}}
  </style>
</head>
<body>
<nav>
  <span class="nav-brand"><span>⚡</span> NovaSpark Admin</span>
  <div style="display:flex;align-items:center;gap:12px">
    <span class="nav-user">👤 ${config.adminUsername}</span>
    <form method="POST" action="/admin/logout" style="margin:0">
      <button type="submit" class="logout-btn">Logout</button>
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

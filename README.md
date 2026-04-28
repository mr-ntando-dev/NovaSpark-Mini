<div align="center">

# ⚡ NovaSpark Mini

**Lean WhatsApp MD Bot with Web Pairing UI**
*Pair from any browser. Bot starts automatically — no copy-pasting, no restarts.*

By [Dev-Ntando](https://github.com/dev-modder) · Powered by [Baileys](https://github.com/WhiskeySockets/Baileys)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/dev-modder/NovaSpark-Mini)

</div>

---

## 🚀 Deploy & Pair in 4 Steps

1. **Click Deploy to Render** above (or connect this repo manually as a Web Service)
2. Set `OWNER_NUMBER` to your WhatsApp number (country code, no +), then deploy
3. Once deployed, visit `https://your-app.onrender.com/pair`
4. Enter your number → copy the 8-digit code → enter it in WhatsApp under **Linked Devices**

**That's it.** The bot comes online automatically the moment WhatsApp confirms. No `SESSION_ID` to copy. No restart. No extra steps.

> Sessions are saved to disk (`session/creds.json`). If the bot restarts, it reconnects using the saved creds — no re-pairing needed unless WhatsApp revokes the session.

---

## 📋 Commands

| Category | Commands |
|----------|----------|
| 🤖 AI | `.ask`, `.ai`, `.chat` — ask anything |
| 🛠️ Tools | `.fact`, `.joke`, `.quote`, `.qr`, `.ping` |
| 👥 Group (admin) | `.antilink`, `.welcome`, `.kick`, `.mute`, `.unmute`, `.tagall`, `.groupinfo` |
| ⚙️ Owner | `.botstats`, `.broadcast` |
| ℹ️ Info | `.menu` |

---

## ⚙️ Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OWNER_NUMBER` | **Yes** | `263786831091` | Your WhatsApp number (no + or spaces) |
| `OWNER_NAME` | No | `Dev-Ntando` | Your display name |
| `BOT_NAME` | No | `NovaSpark Mini` | Bot display name |
| `PREFIX` | No | `.` | Command prefix |
| `TZ` | No | `Africa/Harare` | Timezone |
| `AUTO_READ` | No | `true` | Mark messages as read |
| `AUTO_TYPING` | No | `true` | Show typing indicator |
| `SESSION_ID` | No | — | Optional: pre-seed a session (migration from NovaSpark Bot) |

---

## 🔄 Auto-Reconnect

- On any disconnect → exponential back-off, reconnects automatically
- On 401 (WhatsApp revoked session) → clears stale creds, restarts, you re-pair at `/pair`
- On 515 (restart required, normal after pairing) → auto-reconnects in 2 s

---

## 🔧 Local Development

```bash
git clone https://github.com/dev-modder/NovaSpark-Mini
cd NovaSpark-Mini
npm install
node index.js
# Open http://localhost:3000/pair
```

---

## 📦 Structure

```
novaspark-mini/
├── index.js           # Boot: web server + single Baileys socket
├── server.js          # Express server, /pair UI, /api/pair, /api/status
├── handler.js         # Command router + keyword auto-replies
├── config.js          # All settings (reads env vars)
├── database.js        # Flat JSON database (groups, users)
├── render.yaml        # Render deployment manifest
├── commands/
│   ├── free/          # AI, fact, joke, quote, qr, ping, menu
│   ├── group/         # antilink, welcome, kick, mute, tagall, groupinfo
│   └── owner/         # botstats, broadcast
└── utils/
    ├── api.js         # Free AI fallback chain
    └── session.js     # SESSION_ID encode/decode (optional migration)
```

---

## 🧑‍💻 Credits

Built on [NovaSpark Bot v9](https://github.com/dev-modder/NovaSpark-Bot) by Dev-Ntando.
Powered by [@whiskeysockets/baileys](https://github.com/WhiskeySockets/Baileys).

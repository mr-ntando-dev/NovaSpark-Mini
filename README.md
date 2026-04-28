<div align="center">

# ⚡ NovaSpark Mini

**Lean WhatsApp MD Bot with Web Pairing UI**
*No QR code scanning. Pair from any browser. Auto-runs after pairing.*

By [Dev-Ntando](https://github.com/dev-modder) · Powered by [Baileys](https://github.com/WhiskeySockets/Baileys)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/dev-modder/NovaSpark-Mini)

</div>

---

## 🚀 One-Click Deploy to Render

1. Click **Deploy to Render** above
2. Set your `OWNER_NUMBER` environment variable (your WhatsApp number)
3. Deploy — the bot starts, the web server comes up on your Render URL
4. Visit `https://your-app.onrender.com/pair`
5. Enter your WhatsApp number → get a pairing code → enter it in WhatsApp
6. Copy the `SESSION_ID` shown on the page
7. Go to Render → your service → **Environment** → add `SESSION_ID` = paste value
8. Save → Render restarts → **bot is online automatically** ✅

---

## 🛠️ Commands

| Category | Commands |
|----------|----------|
| 🤖 AI | `.ask`, `.ai`, `.chat` |
| 🛠️ Tools | `.qr`, `.fact`, `.joke`, `.quote`, `.ping` |
| 👥 Group (admin) | `.antilink`, `.welcome`, `.kick`, `.mute`, `.unmute`, `.tagall`, `.groupinfo` |
| ⚙️ Owner | `.botstats`, `.broadcast` |
| ℹ️ Info | `.menu` |

---

## ⚙️ Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SESSION_ID` | After pairing | — | Encoded WhatsApp session (generated at `/pair`) |
| `OWNER_NUMBER` | Yes | `263786831091` | Your WhatsApp number (no + or spaces) |
| `OWNER_NAME` | No | `Dev-Ntando` | Your display name |
| `BOT_NAME` | No | `NovaSpark Mini` | Bot display name |
| `PREFIX` | No | `.` | Command prefix |
| `TZ` | No | `Africa/Harare` | Timezone |
| `AUTO_READ` | No | `true` | Mark messages as read |
| `AUTO_TYPING` | No | `true` | Show typing indicator |

---

## 🔧 Local Development

```bash
git clone https://github.com/dev-modder/NovaSpark-Mini
cd NovaSpark-Mini
npm install
node index.js
# Open http://localhost:3000/pair to pair
```

---

## 📦 Project Structure

```
novaspark-mini/
├── index.js           # Main entry — starts web server + bot
├── server.js          # Express web server + /pair pairing UI
├── handler.js         # Message router
├── config.js          # All configuration (reads from env vars)
├── database.js        # Flat-file JSON database
├── render.yaml        # Render deployment manifest
├── commands/
│   ├── free/          # AI, tools, menu
│   ├── group/         # Group management
│   └── owner/         # Owner-only commands
└── utils/
    ├── api.js         # Free AI endpoints
    └── session.js     # SESSION_ID encode/decode
```

---

## 🔗 Auto-Run After Pairing

NovaSpark Mini is designed so that **after you paste the SESSION_ID into Render**:

- Render auto-restarts the service
- On startup, `index.js` decodes `SESSION_ID` → writes `creds.json`
- Baileys connects using those credentials
- **Bot is fully online — no manual steps needed**

If the session ever expires (401), the bot detects it, clears the stale creds, re-decodes from `SESSION_ID`, and reconnects automatically.

---

## 🧑‍💻 Credits

Built on [NovaSpark Bot](https://github.com/dev-modder/NovaSpark-Bot) by Dev-Ntando.
Powered by [@whiskeysockets/baileys](https://github.com/WhiskeySockets/Baileys).

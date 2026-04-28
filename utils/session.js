/**
 * ⚡ NovaSpark Mini — Session Encoder/Decoder
 * Converts Baileys creds.json  ↔  SESSION_ID string (NovaSpark!<base64gz>)
 * By Dev-Ntando
 */
'use strict';

const zlib = require('zlib');
const fs   = require('fs');
const path = require('path');

const PREFIX = 'NovaSpark!';

/**
 * Decode a SESSION_ID string and write creds.json into sessionDir.
 * Returns true on success, false on failure.
 */
function decodeSession(sessionID, sessionDir) {
  if (!sessionID || sessionID === '') return false;
  try {
    const b64          = sessionID.replace(/^NovaSpark!/, '').replace(/^KnightBot!/, '');
    const buf          = Buffer.from(b64, 'base64');
    const decompressed = zlib.gunzipSync(buf).toString('utf-8');
    JSON.parse(decompressed); // validate
    if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });
    fs.writeFileSync(path.join(sessionDir, 'creds.json'), decompressed);
    return true;
  } catch (e) {
    console.error('[Session] Decode failed:', e.message);
    return false;
  }
}

/**
 * Encode a creds.json file into a SESSION_ID string.
 */
function encodeSession(credsPath) {
  const raw  = fs.readFileSync(credsPath, 'utf-8');
  const comp = zlib.gzipSync(Buffer.from(raw, 'utf-8'));
  return PREFIX + comp.toString('base64');
}

/**
 * Delete creds.json from sessionDir (used on 401 recovery).
 */
function clearSession(sessionDir) {
  const p = path.join(sessionDir, 'creds.json');
  try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
}

module.exports = { decodeSession, encodeSession, clearSession, PREFIX };

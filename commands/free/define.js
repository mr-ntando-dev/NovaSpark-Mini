/**
 * ⚡ NovaSpark Mini v2.0.0 — Dictionary
 * .define <word>
 * Uses Free Dictionary API (no key)
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

module.exports = async (sock, msg, args) => {
  const jid  = msg.key.remoteJid;
  const word = args.join(' ').trim().toLowerCase();

  if (!word) {
    return sock.sendMessage(jid, {
      text: [
        HDR, `║  📖  D I C T I O N A R Y`, FTR, '',
        `❓ *Usage:* \`${config.prefix}define <word>\``,
        `💡 _Example: .define serendipity_`,
        '', SEP, `_⚡ ${config.botName} · Tools_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendPresenceUpdate('composing', jid);

    const res = await axios.get(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
      { timeout: 12000 }
    );
    const entry     = res.data[0];
    const phonetic  = entry.phonetic || entry.phonetics?.find(p => p.text)?.text || '';
    const lines     = [
      HDR, `║  📖  D I C T I O N A R Y`, FTR, '',
      `📝 *${entry.word}*${phonetic ? `  _${phonetic}_` : ''}`, '',
    ];

    let defCount = 0;
    for (const meaning of entry.meanings.slice(0, 3)) {
      lines.push(`🔹 *${meaning.partOfSpeech}*`);
      for (const def of meaning.definitions.slice(0, 2)) {
        defCount++;
        lines.push(`  ${defCount}. ${def.definition}`);
        if (def.example) lines.push(`     _"${def.example}"_`);
      }
      if (meaning.synonyms?.length) {
        lines.push(`  📌 _Synonyms: ${meaning.synonyms.slice(0, 4).join(', ')}_`);
      }
      lines.push('');
    }

    lines.push(SEP, `_⚡ ${config.botName} · Free Dictionary API_`);

    await sock.sendMessage(jid, { text: lines.join('\n') }, { quoted: msg });

  } catch (e) {
    if (e.response?.status === 404) {
      return sock.sendMessage(jid, {
        text: `❌ *"${word}"* not found in the dictionary.\n\nCheck the spelling or try a different word.`,
      }, { quoted: msg });
    }
    await sock.sendMessage(jid, {
      text: `❌ *Dictionary lookup failed.*\n_${e.message}_`,
    }, { quoted: msg });
  }
};

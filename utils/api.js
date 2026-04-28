/**
 * ⚡ NovaSpark Mini — AI API Utility
 * Multi-endpoint free AI with smart fallback. No API key required.
 * By Dev-Ntando
 */
'use strict';

const axios = require('axios');

const http = axios.create({
  timeout: 20000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    Accept: 'application/json, text/plain, */*',
  },
});

async function retry(fn, tries = 3, delay = 800) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); }
    catch (e) { last = e; if (i < tries - 1) await new Promise(r => setTimeout(r, delay * (i + 1))); }
  }
  throw last;
}

async function chatAI(query, systemPrompt) {
  const sys  = systemPrompt || 'You are NovaSpark Mini, a friendly WhatsApp bot by Dev-Ntando. Be concise and helpful.';
  const full = `${sys}\n\nUser: ${query}\nNovaSpark Mini:`;

  const endpoints = [
    async () => {
      const r = await http.get(
        `https://api.shizo.top/ai/gpt?apikey=shizo&query=${encodeURIComponent(full)}&system=${encodeURIComponent(sys)}`,
        { timeout: 15000 }
      );
      const ans = r.data?.msg || r.data?.response || r.data?.data?.msg;
      if (ans?.trim().length > 2) return ans.trim();
      throw new Error('no response');
    },
    async () => {
      const r = await http.get(
        `https://text.pollinations.ai/${encodeURIComponent(full)}?seed=${Date.now() % 9999}`,
        { timeout: 20000 }
      );
      const ans = typeof r.data === 'string' ? r.data.trim() : null;
      if (ans?.length > 2 && !ans.startsWith('{')) return ans;
      throw new Error('pollinations: no text');
    },
  ];

  for (const ep of endpoints) {
    try { return await retry(ep, 2); } catch {}
  }
  return '⚠️ AI is temporarily unavailable. Try again in a moment.';
}

module.exports = { chatAI };

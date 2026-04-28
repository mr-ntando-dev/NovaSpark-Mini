/**
 * ⚡ NovaSpark Mini — Auto-Download Detector
 * Detects TikTok, YouTube, Instagram, Facebook, Pinterest links
 * in any message and auto-triggers the correct downloader.
 * No command prefix needed — just paste a link.
 * By Dev-Ntando
 */
'use strict';

const PATTERNS = {
  tiktok: [
    /https?:\/\/(?:www\.|vm\.|vt\.)?tiktok\.com\//,
    /https?:\/\/(?:www\.)?tiktok\.com\/@/,
    /https?:\/\/(?:www\.)?tiktok\.com\/t\//,
  ],
  youtube: [
    /https?:\/\/(?:www\.)?youtube\.com\/watch/,
    /https?:\/\/(?:www\.)?youtube\.com\/shorts\//,
    /https?:\/\/(?:www\.)?youtube\.com\/live\//,
    /https?:\/\/youtu\.be\//,
    /https?:\/\/music\.youtube\.com\//,
  ],
  instagram: [
    /https?:\/\/(?:www\.)?instagram\.com\/p\//,
    /https?:\/\/(?:www\.)?instagram\.com\/reel\//,
    /https?:\/\/(?:www\.)?instagram\.com\/tv\//,
    /https?:\/\/(?:www\.)?instagram\.com\/stories\//,
  ],
  facebook: [
    /https?:\/\/(?:www\.|m\.)?facebook\.com\//,
    /https?:\/\/(?:www\.|m\.)?fb\.com\//,
    /https?:\/\/fb\.watch\//,
  ],
  pinterest: [
    /https?:\/\/(?:www\.)?pinterest\.com\/pin\//,
    /https?:\/\/(?:www\.)?pinterest\.[a-z]{2,3}\/pin\//,
    /https?:\/\/pin\.it\//,
  ],
};

/**
 * Detect what type of media link is in the text.
 * Returns: 'tiktok' | 'youtube' | 'instagram' | 'facebook' | 'pinterest' | null
 */
function detectLink(text) {
  if (!text) return null;
  for (const [platform, regexes] of Object.entries(PATTERNS)) {
    if (regexes.some(r => r.test(text))) return platform;
  }
  return null;
}

/**
 * Extract the first URL from a message body.
 */
function extractUrl(text) {
  const match = text.match(/https?:\/\/[^\s]+/);
  return match ? match[0] : null;
}

module.exports = { detectLink, extractUrl };

/**
 * ⚡ NovaSpark Mini v2.0.0 — Weather
 * .weather <city>
 * Uses open-meteo (no API key required) + geocoding
 * By Dev-Ntando
 */
'use strict';

const axios  = require('axios');
const config = require('../../config');

const HDR = '╔══════════════════════════════════╗';
const FTR = '╚══════════════════════════════════╝';
const SEP = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

const WMO = {
  0: '☀️ Clear sky', 1: '🌤️ Mainly clear', 2: '⛅ Partly cloudy', 3: '☁️ Overcast',
  45: '🌫️ Fog', 48: '🌫️ Icy fog', 51: '🌦️ Light drizzle', 53: '🌦️ Drizzle',
  55: '🌧️ Heavy drizzle', 61: '🌧️ Light rain', 63: '🌧️ Rain', 65: '🌧️ Heavy rain',
  71: '🌨️ Light snow', 73: '🌨️ Snow', 75: '❄️ Heavy snow',
  80: '🌦️ Rain showers', 81: '🌧️ Showers', 82: '⛈️ Heavy showers',
  95: '⛈️ Thunderstorm', 96: '⛈️ Thunderstorm + hail', 99: '⛈️ Severe thunderstorm',
};

module.exports = async (sock, msg, args) => {
  const jid  = msg.key.remoteJid;
  const city = args.join(' ').trim();

  if (!city) {
    return sock.sendMessage(jid, {
      text: [
        HDR,
        `║  🌤️  W E A T H E R`,
        FTR, '',
        `❓ *Usage:* \`${config.prefix}weather <city>\``,
        `💡 _Examples: Harare, London, New York_`,
        '', SEP, `_⚡ ${config.botName} · Tools_`,
      ].join('\n'),
    }, { quoted: msg });
  }

  try {
    await sock.sendPresenceUpdate('composing', jid);

    // 1. Geocode
    const geo = await axios.get(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
      { timeout: 12000 }
    );
    const loc = geo.data?.results?.[0];
    if (!loc) {
      return sock.sendMessage(jid, {
        text: `❌ *City not found:* _${city}_\n\nTry a different spelling or add the country, e.g. _Harare, Zimbabwe_.`,
      }, { quoted: msg });
    }

    // 2. Fetch weather
    const wx = await axios.get(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
      `&current_weather=true&hourly=relative_humidity_2m,apparent_temperature,precipitation_probability` +
      `&daily=temperature_2m_max,temperature_2m_min,weathercode,precipitation_sum` +
      `&timezone=auto&forecast_days=1`,
      { timeout: 12000 }
    );
    const cw   = wx.data.current_weather;
    const d    = wx.data.daily;
    const h    = wx.data.hourly;
    const idx  = 0;
    const desc = WMO[cw.weathercode] || '🌡️ Unknown';
    const hi   = d.temperature_2m_max?.[idx] ?? '--';
    const lo   = d.temperature_2m_min?.[idx] ?? '--';
    const rain = d.precipitation_sum?.[idx] ?? 0;
    const hum  = h.relative_humidity_2m?.[0] ?? '--';
    const feel = h.apparent_temperature?.[0] ?? '--';

    await sock.sendMessage(jid, {
      text: [
        HDR,
        `║  🌤️  W E A T H E R`,
        FTR, '',
        `📍 *${loc.name}${loc.country ? ', ' + loc.country : ''}*`,
        `🌡️ *Temp:* ${cw.temperature}°C  _(feels like ${feel}°C)_`,
        `🌤️ *Condition:* ${desc}`,
        `💧 *Humidity:* ${hum}%`,
        `🌧️ *Precipitation:* ${rain} mm`,
        `📈 *High:* ${hi}°C  ·  📉 *Low:* ${lo}°C`,
        `💨 *Wind:* ${cw.windspeed} km/h`,
        '', SEP,
        `_⚡ ${config.botName} · Powered by Open-Meteo_`,
      ].join('\n'),
    }, { quoted: msg });

  } catch (e) {
    await sock.sendMessage(jid, {
      text: `❌ *Weather fetch failed.*\n_${e.message}_\n\nTry again in a moment.`,
    }, { quoted: msg });
  }
};

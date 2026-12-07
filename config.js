export default {
  name: 'FANG',
  prefix: '.',
  // Owner phone numbers (digits only, with country code). A LID number also works.
  owners: ['447000000000'],
  pairingNumber: process.env.PAIRING_NUMBER || '',
  sessionDir: 'session',
  pluginDir: 'plugins',
  dataFile: 'data/db.json',
  markOnline: false,
  messageCache: 3000,
  groupCacheTtl: 5 * 60 * 1000,

  // ---- Network -------------------------------------------------------------
  // One or more proxies, comma separated in PROXY_URL. Schemes: http, https, socks4, socks5, socks5h.
  //   PROXY_URL=socks5://user:pass@host:1080,http://backup:3128
  // With several, FANG rotates to the next one after 3 failed reconnects.
  // The owner can also change it live with .setproxy (see .net).
  proxies: (process.env.PROXY_URL || process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '').split(',').map((s) => s.trim()).filter(Boolean),
  waWebSocketUrl: process.env.WA_WS_URL || undefined, // custom/reverse-proxied WhatsApp websocket
  connectTimeoutMs: 60_000,
  keepAliveIntervalMs: 25_000,

  // ---- Sub-bots (.jadibot): let people link their own number as a FANG bot ---
  subBots: { enabled: true, max: 5, dir: 'sessions' },

  // ---- AI: provider "anthropic", or "openai" for any OpenAI-compatible API ---
  // (OpenAI, OpenRouter, Groq, Ollama, LM Studio...). Keep the key in env vars.
  ai: {
    provider: process.env.AI_PROVIDER || 'anthropic',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || '',          // default: claude-sonnet-5-5 / gpt-4o-mini
    baseUrl: process.env.AI_BASE_URL || '',
    system: 'You are FANG, a helpful assistant on WhatsApp. Keep answers short and plain text (no markdown tables).',
    memory: 10,                                 // turns remembered per chat
  },

  // ---- External tools (must be installed on the machine) --------------------
  ffmpeg: 'ffmpeg',
  ytdlp: { bin: 'yt-dlp', maxMB: 90, maxMinutes: 20 },
  sticker: { pack: 'FANG', author: 'Salty Ashes' },

  // ---- Status viewer ---------------------------------------------------------
  status: { emojis: ['💚', '🔥', '😂', '👏', '😍'], delay: [1500, 5000] }, // random pause between views, ms
}

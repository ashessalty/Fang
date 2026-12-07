export default {
  name: 'Fang',
  prefix: '.',
  // Owner phone numbers (digits only, with country code). A LID number also works.
  owners: ['254732647560'],
  pairingNumber: process.env.PAIRING_NUMBER || '',
  // Overridable so a platform volume (Fly, Railway, Render disk...) can keep
  // the WhatsApp session and the database across restarts and deploys.
  sessionDir: process.env.SESSION_DIR || 'session',
  pluginDir: 'plugins',
  dataFile: process.env.DATA_FILE || 'data/db.json',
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

  // ---- Sub-bots (.jadibot): let people link their own number as a Fang bot ---
  subBots: { enabled: true, max: 5, dir: process.env.SUBBOTS_DIR || 'sessions' },

  // ---- AI: provider "anthropic", or "openai" for any OpenAI-compatible API ---
  // (OpenAI, OpenRouter, Groq, Ollama, LM Studio...). Keep the key in env vars.
  ai: {
    provider: process.env.AI_PROVIDER || 'anthropic',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || '',          // default: claude-sonnet-5-5 / gpt-4o-mini
    baseUrl: process.env.AI_BASE_URL || '',
    system: 'You are Fang, a helpful assistant on WhatsApp. Keep answers short and plain text (no markdown tables).',
    memory: 10,                                 // turns remembered per chat
  },

  // ---- External tools (must be installed on the machine) --------------------
  ffmpeg: 'ffmpeg',
  ytdlp: { bin: 'yt-dlp', maxMB: 90, maxMinutes: 20 },
  sticker: { pack: 'Fang', author: 'Salty Ashes' },

  // ---- Status viewer ---------------------------------------------------------
  status: { emojis: ['💚', '🔥', '😂', '👏', '😍'], delay: [1500, 5000] }, // random pause between views, ms

  // ───────────────────────── Ported from the legacy config ─────────────────
  // Values that were global.* before. The 2.0 core does not read them yet;
  // they are here for the plugins that get ported.

  author: 'Salty Ashes',
  packname: 'Sticker',
  watermark: 'Fang',
  title: 'Fang',
  channel: 'https://whatsapp.com/channel/0029Vb8uiZtGehERQYCwiM2H',
  supportGroup: 'https://chat.whatsapp.com/CTbE3DfOmtuKxLA1ujEbaj',
  telegram: 'https://t.me/whotfisfang',
  repo: 'https://github.com/ashessalty/Fang',
  waitMessage: '*_[ ⏳ ] Loading..._*',
  buttons: process.env.USE_BUTTONS !== 'false',
  mods: [],
  premium: [],
  multiplier: 99,
  apis: { delirius: 'https://api.delirius.online' },
  documentTypes: [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/msword',
    'application/pdf',
    'text/rtf',
  ],

  // Menu decorations and logo generators from the legacy menu.
  menu: {
    decor: {
      cmenut: '❖––––––『',
      cmenub: '┊✦ ',
      cmenuf: '╰━═┅═━––––––๑\n',
      cmenua: '\n⌕ ❙❘❙❙❘❙❚❙❘❙❙❚❙❘❙❘❙❚❙❘❙❙❚❙❘❙❙❘❙❚❙❘ ⌕\n     ',
      dmenut: '*❖─┅──┅〈*',
      dmenub: '*┊»*',
      dmenub2: '*┊*',
      dmenuf: '*╰┅────────┅✦*',
      htjava: '⫹⫺',
      htki: '*⭑•̩̩͙⊱•••• ☪*',
      htka: '*☪ ••••̩̩͙⊰•⭑*',
      comienzo: '• • ◕◕════',
      fin: '════◕◕ • •',
    },
    logos: [
      'https://flamingtext.com/net-fu/proxy_form.cgi?&imageoutput=true&script=water-logo&script=water-logo&fontsize=90&doScale=true&scaleWidth=800&scaleHeight=500&fontsize=100&fillTextColor=%23000&shadowGlowColor=%23000&backgroundColor=%23000&text=',
      'https://flamingtext.com/net-fu/proxy_form.cgi?&imageoutput=true&script=crafts-logo&fontsize=90&doScale=true&scaleWidth=800&scaleHeight=500&text=',
      'https://flamingtext.com/net-fu/proxy_form.cgi?&imageoutput=true&script=amped-logo&doScale=true&scaleWidth=800&scaleHeight=500&text=',
      'https://www6.flamingtext.com/net-fu/proxy_form.cgi?&imageoutput=true&script=sketch-name&doScale=true&scaleWidth=800&scaleHeight=500&fontsize=100&fillTextType=1&fillTextPattern=Warning!&text=',
      'https://www6.flamingtext.com/net-fu/proxy_form.cgi?&imageoutput=true&script=sketch-name&doScale=true&scaleWidth=800&scaleHeight=500&fontsize=100&fillTextType=1&fillTextPattern=Warning!&fillColor1Color=%23f2aa4c&fillColor2Color=%23f2aa4c&fillColor3Color=%23f2aa4c&fillColor4Color=%23f2aa4c&fillColor5Color=%23f2aa4c&fillColor6Color=%23f2aa4c&fillColor7Color=%23f2aa4c&fillColor8Color=%23f2aa4c&fillColor9Color=%23f2aa4c&fillColor10Color=%23f2aa4c&fillOutlineColor=%23f2aa4c&fillOutline2Color=%23f2aa4c&backgroundColor=%23101820&text=',
    ],
  },
}

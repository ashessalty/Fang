// ============================================================
//  pair-site.js — the public "connection site"
//
//    node . --site              # pair site on SITE_PORT (default 3001)
//    SITE_PORT=3001 node .      # same thing, env-only
//
//  A small web page where anyone can link a WhatsApp number and walk
//  away with a session ID (lib/session-bundle.js):
//
//    1. visitor types their number      → POST /api/pair
//    2. the site opens a throwaway Baileys connection in its own
//       folder and shows the pairing code (and QR as a fallback)
//    3. visitor links the device in WhatsApp → connection goes 'open'
//    4. visitor collects the session    → POST /api/session
//       The site closes its connection, packs the folder into one
//       string (AES-256-GCM encrypted when SITE_KEY is set) and
//       deletes the folder, so the ID never conflicts with the
//       visitor's own Fang instance.
//
//  Abuse controls: per-IP request rate and active-pairing limit, a
//  global concurrent-connection cap, and a TTL sweep that closes and
//  deletes anything that was never linked in time.
//
//  Env: SITE_PORT (3001), SITE_KEY (encrypts issued IDs), SITE_DIR
//  (data/site-sessions), SITE_TTL_MS (10 min), SITE_MAX_CONNS (8).
// ============================================================

import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import makeWASocket, {
  useMultiFileAuthState, makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion, DisconnectReason, Browsers,
} from 'baileys'
import QRCode from 'qrcode'
import { getProxies } from './bot.js'
import { applyProxy } from './network.js'
import { installSessionGuard } from './session-guard.js'
import { readSessionFiles, encodeSessionBundle, validateNumber } from './session-bundle.js'
import { sleep } from './util.js'

const TTL_MS = Number(process.env.SITE_TTL_MS) || 10 * 60 * 1000
const MAX_CONNS = Number(process.env.SITE_MAX_CONNS) || 8
const MAX_PER_IP = Number(process.env.SITE_MAX_PER_IP) || 10  // pair requests per hour
const MAX_ACTIVE_PER_IP = 2
const REQUEST_WINDOW_MS = 60 * 60 * 1000
const BODY_LIMIT = 4096
const LIVE_STATES = new Set(['starting', 'code', 'linked'])

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > BODY_LIMIT) {
        const e = new Error('body too large')
        e.status = 413
        return reject(e)
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString()))
    req.on('error', reject)
  })
}

const json = (res, data, status = 200) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  res.end(JSON.stringify(data))
}

const html = (res, body, status = 200) => {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(body)
}

// ── The page ────────────────────────────────────────────────────────────────

const style = `
  :root{color-scheme:dark}body{margin:0;font:15px/1.6 system-ui,sans-serif;color:#e8eef7;display:grid;place-items:center;min-height:100vh;background:#0b0d12 url(/bg.jpg) center/cover no-repeat fixed}
  body::before{content:'';position:fixed;inset:0;background:linear-gradient(rgba(8,10,15,.58),rgba(8,10,15,.82));pointer-events:none}
  main{position:relative;z-index:1;width:min(640px,92vw);padding:28px 0}
  .card{background:rgba(18,23,34,.86);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(31,42,58,.9);border-radius:16px;padding:24px;margin-bottom:16px}
  h1{margin:0 0 4px;font-size:26px}h2{margin:0 0 14px;font-size:15px;color:#9fb3cc;text-transform:uppercase;letter-spacing:.08em}
  .sub{color:#7f93ad;margin:0 0 20px}.code{font:700 34px/1.3 ui-monospace,monospace;letter-spacing:.18em;text-align:center;color:#fbbf24;background:#0d121b;border:1px dashed #26344a;border-radius:12px;padding:14px;margin:12px 0}
  .qr{display:block;margin:16px auto;max-width:260px;width:100%;image-rendering:pixelated;background:#fff;border-radius:12px;padding:8px}
  .warn{color:#ffb4b4;background:#2a1518;border:1px solid #4b2226;border-radius:10px;padding:10px 14px;font-size:14px}
  .ok{color:#3ddc97}.bad{color:#ff6b6b}
  textarea{width:100%;box-sizing:border-box;height:110px;resize:vertical;padding:10px;border-radius:10px;border:1px solid #26344a;background:#0d121b;color:inherit;font:12px/1.5 ui-monospace,monospace}
  input{width:100%;box-sizing:border-box;padding:12px 14px;margin:6px 0 14px;border-radius:10px;border:1px solid #26344a;background:#0d121b;color:inherit;font-size:15px}
  button{width:100%;padding:12px;border:0;border-radius:10px;background:#f59e0b;color:#1b1206;font-weight:700;font-size:15px;cursor:pointer;margin-top:6px}
  button.ghost{background:#26344a;color:#e8eef7}
  .err{color:#ff8f8f;margin:8px 0 0}
`

// Client script: plain string concatenation only (it lives inside a template
// literal, so no nested backticks or ${} may appear here).
const script = `
var token = null, poll = null, qrShown = false
function $id(id) { return document.getElementById(id) }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] }) }
function show(id, on) { $id(id).hidden = !on }
function setErr(msg) { $id('err').textContent = msg || '' }
function stopPoll() { if (poll) { clearInterval(poll); poll = null } }

function reset() {
  stopPoll(); token = null; qrShown = false
  show('step2', false); show('step3', false); show('step1', true)
  show('go', true); show('give', false); show('again', false); show('qr', false)
  $id('code').textContent = ''; $id('state').textContent = ''; setErr('')
}

async function startPair() {
  setErr('')
  var number = $id('number').value
  var r
  try {
    r = await (await fetch('/api/pair', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ number: number }),
    })).json()
  } catch (e) { return setErr('Network error: ' + e.message) }
  if (!r.ok) return setErr(r.error || 'Could not start pairing.')
  token = r.token; qrShown = false
  show('step1', false); show('step2', true)
  $id('state').textContent = 'Connecting to WhatsApp...'
  stopPoll(); poll = setInterval(tick, 2500); tick()
}

async function tick() {
  if (!token) return
  var s
  try { s = await (await fetch('/api/status?token=' + encodeURIComponent(token))).json() }
  catch (e) { return setErr('Lost contact with the server.') }
  var st = s.state
  if (st === 'code' && s.code) {
    $id('code').textContent = s.code
    $id('state').textContent = 'Enter this code in WhatsApp, then wait here.'
    if (!qrShown) {
      qrShown = true
      var q = await (await fetch('/api/qr?token=' + encodeURIComponent(token))).json().catch(function () { return {} })
      if (q.qr) { $id('qr').src = q.qr; show('qr', true) }
    }
  } else if (st === 'starting') {
    $id('state').textContent = 'Connecting to WhatsApp...'
  } else if (st === 'linked') {
    $id('code').textContent = ''
    show('qr', false)
    if (s.error) {
      $id('state').innerHTML = '<span class=bad>WhatsApp delivery failed.</span> ' + esc(s.error)
      show('give', true)
    } else {
      $id('state').innerHTML = '<span class=ok>Device linked.</span> Sending your session ID to that number on WhatsApp…'
      show('give', false)
    }
  } else if (st === 'sent') {
    stopPoll()
    $id('code').textContent = ''
    show('qr', false); show('give', false); show('again', false)
    $id('state').innerHTML = '<span class=ok>✓ Session ID sent on WhatsApp.</span> Open the chat with your own number, copy the ID, and set it as FANG_SESSION_ID where your Fang will run.'
  } else if (st === 'failed') {
    stopPoll()
    $id('state').innerHTML = '<span class=bad>' + esc(s.error || 'Pairing failed.') + '</span>'
    show('again', true)
  } else if (st === 'expired' || st === 'gone') {
    stopPoll()
    $id('state').innerHTML = '<span class=bad>This pairing expired. Start a new one.</span>'
    show('again', true)
  }
}

async function giveSession() {
  setErr('')
  var r
  try {
    r = await (await fetch('/api/session', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: token }),
    })).json()
  } catch (e) { return setErr('Network error: ' + e.message) }
  if (!r.ok) return setErr(r.error || 'Could not issue the session.')
  stopPoll()
  show('step2', false); show('step3', true)
  $id('sid').value = r.sessionId
  $id('keynote').hidden = !r.encrypted
  $id('copy').textContent = 'Copy session ID'
}

function copySession() {
  var t = $id('sid')
  t.focus(); t.select()
  var done = function () { $id('copy').textContent = 'Copied!' }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t.value).then(done, function () { document.execCommand('copy'); done() })
  } else { document.execCommand('copy'); done() }
}

$id('go').onclick = startPair
$id('number').addEventListener('keydown', function (e) { if (e.key === 'Enter') startPair() })
$id('give').onclick = giveSession
$id('copy').onclick = copySession
$id('again').onclick = reset
`

const page = `<!doctype html><meta charset="utf-8"><meta name=viewport content="width=device-width,initial-scale=1">
<title>Fang — pair a number</title><style>${style}</style>
<main><div class=card>
 <h1>Fang</h1><p class=sub>Link a WhatsApp number, get a session ID.</p>

 <div id=step1>
  <label class=sub for=number>Your WhatsApp number (with country code)</label>
  <input id=number inputmode=tel autocomplete=tel placeholder="254732647560" autofocus>
  <button id=go>Get pairing code</button>
  <p class=err id=err></p>
 </div>

 <div id=step2 hidden>
  <h2>Link the device</h2>
  <p class=sub>WhatsApp → Settings → Linked devices → Link a device → <b>Link with phone number</b>, then enter:</p>
  <div class=code id=code>…</div>
  <img class=qr id=qr hidden alt="QR code">
  <p class=sub id=state>Connecting to WhatsApp...</p>
  <button id=give hidden>Get session ID</button>
  <button id=again class="ghost" hidden>Start over</button>
 </div>

 <div id=step3 hidden>
  <h2>Your session ID</h2>
  <p class=warn>Keep this secret — it is your WhatsApp login. Anyone with it controls the account. Import it into Fang with <b>FANG_SESSION_ID</b> (plus <b>FANG_SESSION_KEY</b> when marked encrypted), or use <b>.sessionid</b> in your own bot as its owner.</p>
  <textarea id=sid readonly spellcheck=false></textarea>
  <button id=copy>Copy session ID</button>
  <p class=sub id=keynote hidden style="margin-top:10px">This ID is encrypted with the server key: it only works on a Fang instance started with the same SITE_KEY as FANG_SESSION_KEY.</p>
 </div>
</div>
<p class=sub>Powered by Fang — the session folder is deleted from this server once issued.</p>
</main>
<script>${script}</script>`

// ── The server ──────────────────────────────────────────────────────────────

/**
 * The WhatsApp message that carries a session ID to the paired number.
 * Exported for tests; used by deliverOnLink() right after the device links.
 */
export function sessionMessage(number, sessionId, encrypted) {
  return [
    `🔐 Fang session ID for wa.me/${number}`,
    '',
    sessionId,
    '',
    encrypted
      ? 'Import it with FANG_SESSION_ID=<this ID> and FANG_SESSION_KEY=<the site\'s SITE_KEY>, or send .sessionid <this ID> to your Fang bot as its owner.'
      : 'Import it with FANG_SESSION_ID=<this ID> npm start, or send .sessionid <this ID> to your Fang bot as its owner.',
    'Keep it secret — it is your WhatsApp login. Nothing is stored on this server after sending.',
  ].join('\n')
}

/**
 * Start the pair site. Returns a controller with close() (used by the
 * main.js shutdown path). Each pairing gets its own throwaway auth folder
 * under siteDir; nothing survives a restart except what was issued.
 */
export function startPairSite(app, { port = Number(process.env.SITE_PORT) || 3001 } = {}) {
  const { log } = app
  const siteKey = process.env.SITE_KEY || null
  const siteDir = process.env.SITE_DIR || 'data/site-sessions'

  // Orphan folders from a previous crash: the site owns siteDir exclusively.
  fs.mkdirSync(siteDir, { recursive: true })
  for (const entry of fs.readdirSync(siteDir, { withFileTypes: true })) {
    if (entry.isDirectory()) fs.rmSync(path.join(siteDir, entry.name), { recursive: true, force: true })
  }

  const records = new Map() // token -> rec
  const ipLog = new Map()   // ip -> [request timestamps]

  // Page background (assets/pair-bg.jpg), read once and served from memory
  // with a long cache. Missing file → 404 and the CSS keeps its dark base.
  let bgCache
  const loadBg = () => {
    if (bgCache !== undefined) return bgCache
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'pair-bg.jpg')
    bgCache = fs.existsSync(file) ? fs.readFileSync(file) : null
    return bgCache
  }

  function rateLimit(ip) {
    const now = Date.now()
    const recent = (ipLog.get(ip) ?? []).filter((t) => now - t < REQUEST_WINDOW_MS)
    if (recent.length >= MAX_PER_IP) return 'Request limit reached for this IP. Try again in an hour.'
    const all = [...records.values()]
    if (all.filter((r) => r.ip === ip && LIVE_STATES.has(r.state)).length >= MAX_ACTIVE_PER_IP) {
      return 'You already have pairings in progress. Finish or wait for them to expire.'
    }
    if (all.filter((r) => LIVE_STATES.has(r.state) && r.state !== 'linked').length >= MAX_CONNS) {
      return 'The server is busy with other pairings. Try again in a minute.'
    }
    recent.push(now)
    ipLog.set(ip, recent)
    return null
  }

  function discard(rec) {
    rec.closed = true // pending retry/pairing timers must not resurrect it
    try { rec.sock?.end() } catch {}
    fs.rmSync(rec.dir, { recursive: true, force: true })
    records.delete(rec.token)
  }

  // Close and delete anything that was never linked in time; drop issued
  // records and stale IP counters.
  const sweep = setInterval(() => {
    const now = Date.now()
    for (const rec of [...records.values()]) {
      if (rec.state === 'issued') { records.delete(rec.token); continue }
      if (now > rec.expiresAt) discard(rec)
    }
    for (const [ip, times] of ipLog) {
      if (!times.length || now - times[times.length - 1] > REQUEST_WINDOW_MS) ipLog.delete(ip)
    }
  }, 60_000)
  sweep.unref()

  /** One throwaway Baileys connection for a pairing record (retried on drops). */
  function openConnection(rec) {
    if (rec.closed) return Promise.resolve()
    return (async () => {
      const { state, saveCreds } = await useMultiFileAuthState(rec.dir)
      rec.saveCreds = saveCreds
      const { version } = await fetchLatestBaileysVersion().catch(() => ({}))
      const proxies = getProxies(app)
      const proxy = proxies.length ? proxies[(app.proxyIndex ?? 0) % proxies.length] : null
      const net = applyProxy(proxy)
      const logger = log.child({ module: 'pair-site', pair: rec.token.slice(0, 8) }, { level: 'warn' })

      const sock = makeWASocket({
        logger,
        browser: Browsers.macOS('Chrome'),
        auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) },
        markOnlineOnConnect: false,
        syncFullHistory: false,
        connectTimeoutMs: 30_000,
        keepAliveIntervalMs: 25_000,
        ...(version ? { version } : {}),
        ...net,
      })
      rec.sock = sock
      // first send after a fresh link can hit libsignal "No sessions"; reuse
      // the bot's repair-and-retry wrapper (pino child is not callable, adapt)
      installSessionGuard(sock, { log: (msg) => logger.warn(msg) })

      sock.ev.on('creds.update', () => { saveCreds().catch(() => {}) })
      sock.ev.on('connection.update', (u) => {
        if (rec.state === 'issued' || rec.state === 'sent' || rec.closed) return
        if (u.qr) rec.qr = u.qr
        if (u.connection === 'open') {
          rec.state = 'linked'
          rec.expiresAt = Date.now() + TTL_MS
          log.info(`[pair-site] ${rec.number} linked a device`)
          deliverOnLink(rec).catch((err) => log.warn({ err }, '[pair-site] delivery setup failed'))
          return
        }
        if (u.connection !== 'close') return
        const code = u.lastDisconnect?.error?.output?.statusCode
        if (code === DisconnectReason.loggedOut || code === DisconnectReason.badSession) {
          rec.state = 'failed'
          rec.error = 'WhatsApp rejected this session. Start over.'
          return
        }
        // Transient drops before the device was linked: retry a few times.
        if ((rec.state === 'starting' || rec.state === 'code') && rec.attempts++ < 3) {
          rec.state = 'starting'
          setTimeout(() => { openConnection(rec).catch((err) => fail(rec, err)) }, 2000)
        } else {
          fail(rec, new Error(`connection closed (${code})`))
        }
      })

      if (!state.creds.registered) {
        // Same shape as lib/bot.js: the code request only works once the
        // socket has started connecting.
        setTimeout(() => {
          if (rec.closed) return
          sock.requestPairingCode(rec.number)
            .then((code) => {
              if (rec.state === 'starting') { rec.state = 'code'; rec.code = code }
            })
            .catch((err) => fail(rec, err))
        }, 3000)
      } else {
        rec.state = 'linked'
        rec.expiresAt = Date.now() + TTL_MS
      }
    })()
  }

  function fail(rec, err) {
    rec.state = 'failed'
    rec.error = `pairing failed: ${err?.message ?? err}`
    log.warn({ err }, `[pair-site] ${rec.number} failed`)
  }

  /** Settle in-flight key writes, then pack the folder into a session ID. */
  async function buildBundle(rec) {
    await rec.saveCreds?.().catch(() => {})
    await sleep(1200) // let in-flight signal-key writes land on disk
    const files = readSessionFiles(rec.dir)
    if (!files['creds.json']) throw new Error('the session files are incomplete — link again')
    return encodeSessionBundle(files, siteKey)
  }

  /**
   * Right after the device links, message the session ID to that number on
   * WhatsApp: the owner reads it on their own phone and the page never holds
   * it. On any failure the record stays 'linked' with an error set, and the
   * page offers the manual collection button instead.
   */
  async function deliverOnLink(rec) {
    const sessionId = await buildBundle(rec)
    try {
      await rec.sock.sendMessage(
        `${rec.number}@s.whatsapp.net`,
        { text: sessionMessage(rec.number, sessionId, !!siteKey) },
      )
    } catch (err) {
      rec.error = `WhatsApp delivery failed (${err?.message ?? err}). Collect the ID on the page instead.`
      log.warn({ err }, `[pair-site] could not message ${rec.number}`)
      return
    }
    try { rec.sock?.end() } catch {}
    fs.rmSync(rec.dir, { recursive: true, force: true })
    rec.state = 'sent'
    rec.expiresAt = Date.now() + TTL_MS
    log.info(`[pair-site] session ID sent to ${rec.number}`)
  }

  /** Manual fallback: close the pairing connection and pack the folder. */
  async function issue(rec) {
    if (rec.state === 'sent') {
      const e = new Error('this session ID was already sent to the number on WhatsApp')
      e.status = 409
      throw e
    }
    if (rec.state !== 'linked') {
      const e = new Error(`the device is not linked yet (state: ${rec.state})`)
      e.status = 409
      throw e
    }
    try { rec.sock?.end() } catch {}
    const sessionId = await buildBundle(rec)
    fs.rmSync(rec.dir, { recursive: true, force: true })
    rec.state = 'issued'
    records.delete(rec.token)
    return sessionId
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const ip = req.socket.remoteAddress || 'unknown'
    try {
      if (url.pathname === '/') return html(res, page)
      if (url.pathname === '/bg.jpg') {
        const buf = loadBg()
        if (!buf) return json(res, { ok: false, error: 'not found' }, 404)
        res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' })
        return res.end(buf)
      }
      if (url.pathname === '/health') return json(res, { ok: true, uptime: Math.floor(process.uptime()) })

      if (url.pathname === '/api/pair' && req.method === 'POST') {
        const blocked = rateLimit(ip)
        if (blocked) return json(res, { ok: false, error: blocked }, 429)
        let body = {}
        try { body = JSON.parse((await readBody(req)) || '{}') } catch { return json(res, { ok: false, error: 'invalid JSON' }, 400) }
        const number = validateNumber(body.number)
        if (!number) return json(res, { ok: false, error: 'Enter your WhatsApp number with country code, digits only (e.g. 254732647560).' }, 400)

        const token = crypto.randomBytes(16).toString('hex')
        const rec = {
          token, number, ip,
          dir: path.join(siteDir, token),
          state: 'starting', code: null, qr: null, error: null,
          sock: null, saveCreds: null, attempts: 0,
          createdAt: Date.now(), expiresAt: Date.now() + TTL_MS,
        }
        records.set(token, rec)
        openConnection(rec).catch((err) => fail(rec, err))
        return json(res, { ok: true, token, expiresAt: rec.expiresAt })
      }

      if (url.pathname === '/api/status' && req.method === 'GET') {
        const rec = records.get(url.searchParams.get('token') || '')
        if (!rec) return json(res, { state: 'gone' })
        return json(res, { state: rec.state, code: rec.code, error: rec.error })
      }

      if (url.pathname === '/api/qr' && req.method === 'GET') {
        const rec = records.get(url.searchParams.get('token') || '')
        if (!rec?.qr || rec.state === 'issued') return json(res, { qr: null })
        return json(res, { qr: await QRCode.toDataURL(rec.qr, { margin: 1, width: 260 }) })
      }

      if (url.pathname === '/api/session' && req.method === 'POST') {
        let body = {}
        try { body = JSON.parse((await readBody(req)) || '{}') } catch { return json(res, { ok: false, error: 'invalid JSON' }, 400) }
        const rec = records.get(body.token || '')
        if (!rec) return json(res, { ok: false, error: 'Unknown pairing. Start over.' }, 404)
        const sessionId = await issue(rec)
        return json(res, { ok: true, sessionId, encrypted: !!siteKey })
      }

      json(res, { ok: false, error: 'not found' }, 404)
    } catch (err) {
      log.error({ err }, '[pair-site] request failed')
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500
      if (res.headersSent) return res.end()
      if (url.pathname.startsWith('/api/')) return json(res, { ok: false, error: err.message }, status)
      html(res, 'Internal error', 500)
    }
  })

  server.on('error', (err) => log.error({ err }, '[pair-site] server error'))
  server.listen(port, () => log.info(`[pair-site] listening on http://localhost:${port}${siteKey ? ' (sessions encrypted)' : ''}`))

  return {
    server,
    close() {
      clearInterval(sweep)
      for (const rec of [...records.values()]) discard(rec)
      server.close()
    },
  }
}
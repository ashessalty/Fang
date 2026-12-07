// lib/panel.js
// Dependency-free web panel (node:http): status dashboard + QR/pairing code
// for headless deploys. Enabled with `node . --server` (see Procfile).
//
// Security: everything except /login requires a session cookie. The password
// comes from WEB_PASSWORD, or is generated once and kept in
// data/panel-password.txt. The QR is as sensitive as the bot's session:
// whoever scans it links a device to the account.
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import QRCode from 'qrcode'

const COOKIE = 'fang_panel'
const SESSION_MS = 7 * 24 * 60 * 60 * 1000
const sessions = new Map() // token -> expires

function readPassword(app) {
  if (process.env.WEB_PASSWORD) return { password: process.env.WEB_PASSWORD, source: 'WEB_PASSWORD' }
  const file = path.join(
    app.config?.dataFile ? path.dirname(app.config.dataFile) : 'data',
    'panel-password.txt',
  )
  try {
    const saved = fs.readFileSync(file, 'utf8').trim()
    if (saved) return { password: saved, source: file }
  } catch {}
  const password = crypto.randomBytes(6).toString('base64url')
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, password)
  } catch {}
  return { password, source: file, generated: true }
}

function readBody(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) return reject(new Error('body too large'))
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString()))
    req.on('error', reject)
  })
}

const json = (res, data) => {
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  res.end(JSON.stringify(data))
}

const html = (res, body, status = 200) => {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(body)
}

const style = `
  :root{color-scheme:dark}body{margin:0;font:15px/1.6 system-ui,sans-serif;background:#0b0d12;color:#e8eef7;display:grid;place-items:center;min-height:100vh}
  main{width:min(680px,92vw);padding:28px 0}.card{background:#121722;border:1px solid #1f2a3a;border-radius:16px;padding:24px;margin-bottom:16px}
  h1{margin:0 0 4px;font-size:26px}h2{margin:0 0 14px;font-size:15px;color:#9fb3cc;text-transform:uppercase;letter-spacing:.08em}
  .sub{color:#7f93ad;margin:0 0 20px}.row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid #1a2331}
  .row:last-child{border:0}.k{color:#8da2bb}.v{font-family:ui-monospace,monospace;text-align:right;word-break:break-all}
  .ok{color:#3ddc97}.bad{color:#ff6b6b}.qr{display:block;margin:16px auto;max-width:320px;width:100%;image-rendering:pixelated;background:#fff;border-radius:12px;padding:8px}
  code{background:#1a2331;padding:2px 7px;border-radius:6px;font-size:13px}
  input{width:100%;box-sizing:border-box;padding:12px 14px;margin:6px 0 14px;border-radius:10px;border:1px solid #26344a;background:#0d121b;color:inherit;font-size:15px}
  button{width:100%;padding:12px;border:0;border-radius:10px;background:#f59e0b;color:#1b1206;font-weight:700;font-size:15px;cursor:pointer}
  a{color:#fbbf24}.err{color:#ff8f8f;margin:0 0 10px}
`

const loginPage = (error) => `<!doctype html><meta charset="utf-8"><meta name=viewport content="width=device-width,initial-scale=1">
<title>Fang panel</title><style>${style}</style>
<main><div class=card><h1>Fang</h1><p class=sub>Web panel</p>
${error ? `<p class=err>${error}</p>` : ''}
<form method=post action=/login><input type=password name=password placeholder="Panel password" autofocus><button>Log in</button></form>
</div></main>`

const dashboard = () => `<!doctype html><meta charset="utf-8"><meta name=viewport content="width=device-width,initial-scale=1">
<title>Fang panel</title><style>${style}</style>
<main>
 <div class=card><h1>Fang</h1><p class=sub>WhatsApp bot panel</p><div id=status>Loading...</div></div>
 <div class=card id=qrcard hidden><h2>Link a device</h2><p class=sub>WhatsApp → Linked devices → Link a device, then scan:</p><img class=qr id=qr alt="QR"><div id=pairing></div></div>
 <div class=card><h2>Settings</h2>
  <label class=sub for=prefix>Prefix</label><input id=prefix maxlength=2>
  <label class=sub for=mode>Mode</label>
  <select id=mode style="width:100%;box-sizing:border-box;padding:12px 14px;margin:6px 0 14px;border-radius:10px;border:1px solid #26344a;background:#0d121b;color:inherit;font-size:15px">
   <option value=public>public</option><option value=private>private</option>
  </select>
  <button id=save>Save settings</button>
  <button id=reload style="margin-top:8px;background:#26344a;color:#e8eef7">Reload plugins</button>
  <p class=sub id=settingsMsg style="margin:10px 0 0"></p>
 </div>
 <p><a href=/logout>Log out</a></p>
</main>
<script>
const rows = (o) => Object.entries(o).map(([k, v]) => '<div class=row><span class=k>' + k + '</span><span class=v>' + v + '</span></div>').join('')
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
async function tick() {
  try {
    const s = await (await fetch('/api/status')).json()
    document.getElementById('status').innerHTML = rows({
      Bot: esc(s.user || 'not linked'),
      Status: s.connected ? '<span class=ok>connected</span>' : '<span class=bad>waiting for pairing</span>',
      Uptime: Math.floor(s.uptime / 60) + 'm ' + (s.uptime % 60) + 's',
      Plugins: s.plugins, Commands: s.commands,
      Connections: s.bots.length ? esc(s.bots.join(', ')) : '-',
    })
    const card = document.getElementById('qrcard')
    if (!s.connected) {
      card.hidden = false
      const q = await (await fetch('/api/qr')).json()
      if (q.qr) document.getElementById('qr').src = q.qr
      document.getElementById('pairing').innerHTML = s.pairing ? '<p>Pairing code: <code>' + esc(s.pairing) + '</code></p>' : ''
    } else card.hidden = true
  } catch (e) { document.getElementById('status').textContent = 'Panel unreachable: ' + e.message }
}
const $id = (id) => document.getElementById(id)
async function loadSettings() {
  try {
    const s = await (await fetch('/api/settings')).json()
    $id('prefix').value = s.prefix
    $id('mode').value = s.mode
  } catch {}
}
$id('save').onclick = async () => {
  const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prefix: $id('prefix').value, mode: $id('mode').value }) })
  $id('settingsMsg').textContent = r.ok ? 'Saved.' : 'Error saving settings.'
}
$id('reload').onclick = async () => {
  const d = await (await fetch('/api/reload', { method: 'POST' })).json().catch(() => ({}))
  $id('settingsMsg').textContent = d.ok ? d.plugins + ' plugins, ' + d.commands + ' commands.' : 'Reload failed.'
}
loadSettings()
tick(); setInterval(tick, 3000)
</script>`

function statusOf(app) {
  const main = app.bots?.get('main')
  return {
    name: app.config?.name ?? 'Fang',
    connected: !!main?.sock?.user,
    user: main?.sock?.user?.id ?? null,
    uptime: Math.floor(process.uptime()),
    plugins: app.plugins?.plugins?.size ?? 0,
    commands: app.plugins?.commands?.size ?? 0,
    bots: [...(app.bots?.keys() ?? [])],
    pairing: app.panel?.pairing ?? null,
  }
}

export function startPanel(app, { port = Number(process.env.PORT) || 3000 } = {}) {
  const { password, source, generated } = readPassword(app)
  app.panel = { qr: null, pairing: null, port }
  if (generated) app.log.warn(`[panel] generated password (saved in ${source}): ${password}`)
  else app.log.info(`[panel] password from ${source}`)

  const attempts = new Map() // ip -> { count, until }
  // Forget expired login sessions and rate-limit entries.
  const prune = () => {
    const now = Date.now()
    for (const [token, exp] of sessions) if (exp <= now) sessions.delete(token)
    for (const [ip, a] of attempts) if (a.until && a.until <= now) attempts.delete(ip)
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const ip = req.socket.remoteAddress || 'unknown'
    const match = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))
    const token = match ? decodeURIComponent(match[1]) : null
    const expires = token ? sessions.get(token) : 0
    const authed = !!expires && expires > Date.now()

    try {
      if (url.pathname === '/login' && req.method === 'POST') {
        prune()
        const given = new URLSearchParams(await readBody(req)).get('password') || ''
        const a = attempts.get(ip) || { count: 0, until: 0 }
        if (a.until > Date.now()) return html(res, loginPage('Too many attempts. Try again in a few minutes.'), 429)
        const ok = given.length === password.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(password))
        if (!ok) {
          a.count += 1
          if (a.count >= 5) { a.until = Date.now() + 5 * 60_000; a.count = 0 }
          attempts.set(ip, a)
          return html(res, loginPage('Wrong password.'), 401)
        }
        attempts.delete(ip)
        const newToken = crypto.randomBytes(24).toString('hex')
        sessions.set(newToken, Date.now() + SESSION_MS)
        res.writeHead(302, {
          'set-cookie': `${COOKIE}=${newToken}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}`,
          location: '/',
        })
        return res.end()
      }

      if (url.pathname === '/logout') {
        if (token) sessions.delete(token)
        res.writeHead(302, { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0`, location: '/' })
        return res.end()
      }

      // Unauthenticated health probe for platform checks (Render, Kubernetes...).
      if (url.pathname === '/health') return json(res, { ok: true, uptime: Math.floor(process.uptime()) })

      if (!authed) {
        if (url.pathname.startsWith('/api/')) {
          res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          return res.end(JSON.stringify({ error: 'unauthorized' }))
        }
        return html(res, loginPage(url.searchParams.has('error') ? 'Wrong password.' : ''))
      }

      if (url.pathname === '/api/status') return json(res, statusOf(app))
      if (url.pathname === '/api/qr') {
        if (!app.panel.qr) return json(res, { qr: null })
        return json(res, { qr: await QRCode.toDataURL(app.panel.qr, { margin: 1, width: 320 }) })
      }
      if (url.pathname === '/api/settings') {
        if (req.method === 'GET') {
          return json(res, { prefix: app.config.prefix, mode: app.db.getGlobal('mode', 'public') })
        }
        if (req.method === 'POST') {
          let body = {}
          try { body = JSON.parse((await readBody(req)) || '{}') } catch {}
          if (typeof body.prefix === 'string' && body.prefix.length >= 1 && body.prefix.length <= 2) {
            app.config.prefix = body.prefix
            app.db.setGlobal('prefix', body.prefix)
          }
          if (['public', 'private'].includes(body.mode)) app.db.setGlobal('mode', body.mode)
          return json(res, { ok: true, prefix: app.config.prefix, mode: app.db.getGlobal('mode', 'public') })
        }
      }
      if (url.pathname === '/api/reload' && req.method === 'POST') {
        for (const file of [...app.plugins.plugins.keys()]) await app.plugins.load(file)
        return json(res, { ok: true, plugins: app.plugins.plugins.size, commands: app.plugins.commands.size })
      }
      if (url.pathname === '/') return html(res, dashboard())
      html(res, 'Not found', 404)
    } catch (err) {
      app.log.error({ err }, '[panel] request failed')
      if (!res.headersSent) html(res, 'Internal error', 500)
      else res.end()
    }
  })

  server.on('error', (err) => app.log.error({ err }, '[panel] server error'))
  app.panel.server = server
  server.listen(port, () => app.log.info(`[panel] listening on http://localhost:${port}`))
  return server
}

// Smoke test: start the pair site with a stub app and exercise the HTTP
// surface that does not need a real WhatsApp connection.
import pino from 'pino'
import { startPairSite } from '../lib/pair-site.js'

const app = {
  log: pino({ level: 'silent' }),
  config: { proxies: [] },
  db: { getGlobal: (_k, d) => d },
  proxyIndex: 0,
}

const site = startPairSite(app, { port: 3179 })
const base = 'http://127.0.0.1:3179'
const results = []
const check = (name, ok, extra = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
  if (!ok) process.exitCode = 1
}

try {
  await new Promise((r) => setTimeout(r, 300))

  const home = await fetch(base + '/')
  const homeHtml = await home.text()
  check('GET / serves the page', home.status === 200 && homeHtml.includes('Fang') && homeHtml.includes('/api/pair'))

  const health = await (await fetch(base + '/health')).json()
  check('GET /health', health.ok === true)

  const gone = await (await fetch(base + '/api/status?token=nope')).json()
  check('unknown token → gone', gone.state === 'gone')

  const bad = await fetch(base + '/api/pair', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ number: 'abc' }),
  })
  const badJson = await bad.json()
  check('invalid number rejected', bad.status === 400 && badJson.ok === false, badJson.error)

  const good = await fetch(base + '/api/pair', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ number: '+254 732-647 560' }),
  })
  const goodJson = await good.json()
  check('valid number accepted, token issued', good.status === 200 && goodJson.ok && /^[0-9a-f]{32}$/.test(goodJson.token))

  const notLinked = await fetch(base + '/api/session', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: goodJson.token }),
  })
  check('issue before linked → 409', notLinked.status === 409)

  const junk = await fetch(base + '/api/session', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: 'not json',
  })
  check('junk body → 400', junk.status === 400)

  const nf = await fetch(base + '/api/nope')
  check('unknown api path → 404', nf.status === 404)

  // the throwaway pairing folder must exist while the record is live
  const { readdirSync } = await import('node:fs')
  const dirs = readdirSync('data/site-sessions')
  check('pairing folder created', dirs.includes(goodJson.token), dirs.join(','))
} catch (err) {
  check('smoke run', false, err.message)
} finally {
  site.close()
  const { rmSync } = await import('node:fs')
  rmSync('data/site-sessions', { recursive: true, force: true })
}

console.log(results.join('\n'))
// A background pairing attempt may still hold a socket handle; do not linger.
process.exit(process.exitCode ?? 0)
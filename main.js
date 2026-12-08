import './src/libraries/loadenv.js'
import pino from 'pino'
import fs from 'node:fs'
import path from 'node:path'
import config from './config.js'
import { PluginManager } from './lib/plugins.js'
import { startBot } from './lib/bot.js'
import { importSessionBundle } from './lib/session-bundle.js'
import { DB } from './lib/db.js'
import { MessageStore, TTLCache } from './lib/store.js'

const log = pino({ level: process.env.LOG_LEVEL || 'info' })
process.on('unhandledRejection', (err) => log.error({ err }, 'unhandledRejection'))
// An uncaught exception leaves the process in an unknown state: log it and exit.
// The launcher restarts us, and the exit handler below flushes the database.
process.on('uncaughtException', (err) => {
  log.error({ err }, 'uncaughtException')
  process.exit(1)
})

// Shared state handed to every plugin as ctx.app / { app } in events
const app = {
  config, log, startedAt: Date.now(),
  db: new DB(config.dataFile),
  store: new MessageStore(config.messageCache),
  groupCache: new TTLCache(config.groupCacheTtl),
  polls: new Map(),
  bots: new Map(),     // id -> controller (main + sub-bots)
  proxyIndex: 0,
}
config.prefix = app.db.getGlobal('prefix', config.prefix) // .setprefix persists here
// Never lose pending database writes: flush before any exit path and on Ctrl+C/SIGTERM.
const shutdown = () => {
  app.panel?.server?.close()
  app.pairSite?.close()
  app.db.flush()
  process.exit(0)
}
process.once('exit', () => app.db.flush())
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, shutdown)
// The launcher (index.js) asks for a clean shutdown over IPC: the portable path
// on Windows, where a killed child cannot run its own handlers.
process.on('message', (msg) => {
  if (msg === 'shutdown') shutdown()
})
app.getGroup = async (sock, jid) => {
  let md = app.groupCache.get(jid)
  if (!md) { md = await sock.groupMetadata(jid); app.groupCache.set(jid, md) }
  return md
}
app.plugins = new PluginManager(config.pluginDir, app) // loaded once, survives reconnects
await app.plugins.loadAll()

// `node . --server` (see Procfile) also starts the web panel: status + QR /
// pairing code, so a headless deploy can be linked from the browser.
if (process.argv.includes('--server')) {
  const { startPanel } = await import('./lib/panel.js')
  startPanel(app)
}

// `--site` (or setting SITE_PORT) serves the public pair site: link a number
// in the browser and get a session ID back (lib/pair-site.js).
if (process.argv.includes('--site') || process.env.SITE_PORT) {
  const { startPairSite } = await import('./lib/pair-site.js')
  app.pairSite = startPairSite(app)
}

// A session ID (from the pair site or a backup) bootstraps a fresh install:
// when there is no session yet, FANG_SESSION_ID is imported into sessionDir.
// Encrypted bundles (FANG1E.) need FANG_SESSION_KEY — the site's SITE_KEY.
if (process.env.FANG_SESSION_ID && !fs.existsSync(path.join(config.sessionDir, 'creds.json'))) {
  try {
    const n = importSessionBundle(process.env.FANG_SESSION_ID, config.sessionDir, process.env.FANG_SESSION_KEY)
    log.info(`[main] imported FANG_SESSION_ID (${n} files) into ${config.sessionDir}`)
  } catch (err) {
    log.error({ err }, '[main] FANG_SESSION_ID import failed — starting without it')
  }
}

startBot(app, {
  id: 'main', sessionDir: config.sessionDir, pairingNumber: config.pairingNumber,
  onQR: (qr) => { if (app.panel) app.panel.qr = qr },
  onOpen: () => { if (app.panel) { app.panel.qr = null; app.panel.pairing = null } },
  onPairingCode: (code) => {
    console.log(`[main] pairing code: ${code}`)
    if (app.panel) app.panel.pairing = code
  },
  onFatal: () => process.exit(2), // launcher will not restart
})

// bring sub-bots back after a restart
const { subBots } = config
if (subBots.enabled && fs.existsSync(subBots.dir)) {
  for (const entry of fs.readdirSync(subBots.dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const dir = path.join(subBots.dir, entry.name)
    startBot(app, { id: `sub-${entry.name}`, sessionDir: dir, onFatal: () => fs.rmSync(dir, { recursive: true, force: true }) })
  }
}

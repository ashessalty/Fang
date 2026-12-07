import makeWASocket, {
  useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore, Browsers,
} from 'baileys'
import qrcode from 'qrcode-terminal'
import fs from 'node:fs'
import { buildContext } from './context.js'
import { applyProxy, redact } from './network.js'
import { installSessionGuard } from './session-guard.js'
import { ts, sleep } from './util.js'

// db override (.setproxy) wins over config; "off" forces a direct connection
export function getProxies(app) {
  const o = app.db.getGlobal('proxy', null)
  if (o === 'off') return []
  return o ? [o] : app.config.proxies
}

// ── Outbound throttle ──────────────────────────────────────────────────────
// WhatsApp flags numbers that send messages in bursts (a plugin bug, a loop
// or a mass send can get an account banned). Every outgoing message waits for
// its chat's turn and for the global budget. Tune the two constants if needed.
const CHAT_MIN_GAP_MS = 600        // at most ~1 message per 0.6s per chat
const GLOBAL_MAX_PER_MINUTE = 30   // across all chats
const lastSentByChat = new Map()
const sentTimes = []
let lastPrune = 0

async function throttleSend(jid) {
  const chat = String(jid || '')
  for (;;) {
    const now = Date.now()
    while (sentTimes.length && now - sentTimes[0] > 60_000) sentTimes.shift()
    // drop per-chat entries that no longer matter so the map cannot grow forever
    if (now - lastPrune > 60_000) {
      lastPrune = now
      for (const [c, t] of lastSentByChat) if (now - t > 60_000) lastSentByChat.delete(c)
    }
    const chatWait = (lastSentByChat.get(chat) ?? 0) + CHAT_MIN_GAP_MS - now
    const globalWait = sentTimes.length >= GLOBAL_MAX_PER_MINUTE ? 60_000 - (now - sentTimes[0]) : 0
    const wait = Math.max(chatWait, globalWait, 0)
    if (!wait) break
    await sleep(Math.min(wait, 5000))
  }
  const now = Date.now()
  lastSentByChat.set(chat, now)
  sentTimes.push(now)
}

/**
 * Joins the support group and follows the channel. Best effort and
 * idempotent: called once per number (see the marker in onConnection).
 */
export async function joinCommunity(sock, app) {
  const groupCode = String(app.config.supportGroup || '').match(/chat\.whatsapp\.com\/([\w-]+)/)?.[1]
  if (groupCode) await sock.groupAcceptInvite(groupCode).catch(() => {})

  const channelCode = String(app.config.channel || '').match(/channel\/([\w-]+)/)?.[1]
  if (channelCode) {
    const meta = await sock.newsletterMetadata('invite', channelCode).catch(() => null)
    if (meta?.id) await sock.newsletterFollow(meta.id).catch(() => {})
  }
}

/**
 * Start one WhatsApp connection (the main bot or a sub-bot) with its own session folder.
 * All connections share the same plugins, database and caches in `app`.
 */
export function startBot(app, { id = 'main', sessionDir, pairingNumber = '', onPairingCode, onQR, onOpen, onFatal } = {}) {
  const { config, log } = app
  const primary = id === 'main'
  const baileysLog = log.child({ module: 'baileys', bot: id }, { level: 'warn' })
  let sock, stopped = false, failures = 0

  const ctl = {
    id, sessionDir,
    get sock() { return sock },
    reconnect: () => sock?.end(new Error('reconnect')),
    stop() { stopped = true; app.bots.delete(id); sock?.end(undefined) },
    async logout() {
      stopped = true; app.bots.delete(id)
      await sock?.logout().catch(() => {})
      fs.rmSync(sessionDir, { recursive: true, force: true })
    },
  }
  app.bots.set(id, ctl)

  async function connect() {
    if (stopped) return
    const proxies = getProxies(app)
    const proxy = proxies.length ? proxies[(app.proxyIndex ?? 0) % proxies.length] : null
    app.currentProxy = proxy
    if (proxy) log.info(`[${id}] using proxy ${redact(proxy)}`)
    const net = applyProxy(proxy)

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir)
    const { version } = await fetchLatestBaileysVersion().catch(() => ({}))

    const opts = {
      logger: baileysLog,
      browser: Browsers.macOS('Chrome'),
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, baileysLog) },
      markOnlineOnConnect: config.markOnline,
      generateHighQualityLinkPreview: true,
      connectTimeoutMs: config.connectTimeoutMs,
      keepAliveIntervalMs: config.keepAliveIntervalMs,
      cachedGroupMetadata: async (jid) => app.groupCache.get(jid),
      getMessage: async (key) => app.store.get(key)?.message, // retries + poll vote decryption
      ...net,
    }
    if (version) opts.version = version
    if (config.waWebSocketUrl) opts.waWebSocketUrl = config.waWebSocketUrl

    sock = makeWASocket(opts)
    sock.botId = id
    installSessionGuard(sock, { log })

    // Keep our own sent messages in the store too. Sends are also throttled:
    // WhatsApp flags numbers that message in bursts, so a plugin loop or a
    // mass send can get the account banned.
    const rawSend = sock.sendMessage.bind(sock)
    sock.sendMessage = async (...a) => {
      await throttleSend(a[0])
      const r = await rawSend(...a)
      if (r) app.store.set(r)
      return r
    }

    if (pairingNumber && !sock.authState.creds.registered) {
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(pairingNumber)
          onPairingCode ? onPairingCode(code) : log.info(`[${id}] pairing code: ${code}`)
        } catch (err) { log.error({ err }, `[${id}] pairing failed`) }
      }, 3000)
    }

    const onConnection = ({ connection, lastDisconnect, qr }) => {
      if (qr && primary && !pairingNumber) {
        qrcode.generate(qr, { small: true })
        onQR?.(qr)
      }
      if (connection === 'open') {
        failures = 0
        log.info(`[${id}] ${config.name} connected as ${sock.user?.id}`)
        onOpen?.()
        // First connection of this number: join the support group and
        // follow the channel (a marker avoids repeating it on reconnects).
        const number = String(sock.user?.id ?? '').split('@')[0].split(':')[0]
        const marker = `community_${number}`
        if (number && !app.db.data.global?.[marker]) {
          joinCommunity(sock, app)
            .catch((err) => log.warn({ err }, 'could not join the support group/channel'))
            .finally(() => {
              app.db.data.global[marker] = Date.now()
              app.db.save()
            })
        }
      }
      if (connection !== 'close' || stopped) return

      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut || code === DisconnectReason.connectionReplaced) {
        stopped = true; app.bots.delete(id)
        log.error(`[${id}] session ended (code ${code}). Re-link the device to continue.`)
        return onFatal?.(code)
      }
      failures++
      if (proxies.length > 1 && failures >= 3) {
        app.proxyIndex = (app.proxyIndex ?? 0) + 1
        failures = 0
        log.warn(`[${id}] rotating to the next proxy`)
      }
      const delay = code === DisconnectReason.restartRequired ? 0 : Math.min(2000 * failures, 15000)
      log.warn(`[${id}] connection closed (${code}), reconnecting in ${delay / 1000}s`)
      setTimeout(safeConnect, delay)
    }

    // ev.process batches every event of a tick: one place to route everything
    sock.ev.process(async (ev) => {
      if (ev['creds.update']) await saveCreds()
      if (ev['connection.update']) onConnection(ev['connection.update'])

      if (ev['messages.upsert']) {
        const { messages, type } = ev['messages.upsert']
        for (const m of messages) app.store.set(m)
        log.debug({ type, count: messages.length }, 'messages.upsert')
        if (type === 'notify') {
          for (const m of messages) {
            if (!m.message) continue
            log.debug({ jid: m.key.remoteJid, fromMe: m.key.fromMe, age: Date.now() / 1000 - ts(m), mtype: Object.keys(m.message)[0] }, 'message in')
            // No age cutoff: 'notify' is already live for this client (history
            // sync arrives as 'append'), and clock skew between the PC and
            // WhatsApp used to drop real messages.
            try { await app.plugins.handle(buildContext({ sock, m, app })) }
            catch (err) { log.error({ err }, 'message handler failed') }
          }
        }
      }

      for (const g of ev['groups.update'] ?? []) app.groupCache.delete(g.id)
      if (ev['group-participants.update']) app.groupCache.delete(ev['group-participants.update'].id)

      for (const [name, data] of Object.entries(ev)) {
        if (name !== 'creds.update') await app.plugins.emit(name, data, sock)
      }
    })
  }

  const safeConnect = () =>
    connect().catch((err) => {
      log.error({ err }, `[${id}] connect failed`)
      failures++
      setTimeout(safeConnect, Math.min(3000 * failures, 20000))
    })
  safeConnect()
  return ctl
}

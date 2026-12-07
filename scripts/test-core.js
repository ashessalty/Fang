// Core tests (no dependencies): node scripts/test-core.js
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fang-test-'))
let passed = 0
const test = async (name, fn) => {
  try {
    await fn()
    passed++
    console.log(`ok - ${name}`)
  } catch (err) {
    console.error(`FAIL - ${name}`)
    console.error(err)
    process.exitCode = 1
  }
}

// ── lib/db ───────────────────────────────────────────────────────────────
const { DB } = await import('../lib/db.js')
await test('DB applies the dick defaults with 2.0 overrides', () => {
  const db = new DB(path.join(tmp, 'db.json'))
  const u = db.user('111')
  assert.equal(u.limit, 20)
  assert.equal(u.health, 100)
  assert.equal(u.afk, null)
  assert.equal(u.language, 'en')
  assert.equal(u.coins, 100)
})
await test('DB deep-clones nested defaults per user', () => {
  const db = new DB(path.join(tmp, 'db2.json'))
  db.user('1').gameglx.x = 9
  assert.equal(db.user('2').gameglx.x, undefined)
})
await test('DB global/chat getters and setters', () => {
  const db = new DB(path.join(tmp, 'db3.json'))
  db.setGlobal('mode', 'private')
  assert.equal(db.getGlobal('mode', 'public'), 'private')
  db.set('g@g.us', 'welcome', false)
  assert.equal(db.get('g@g.us', 'welcome', true), false)
  assert.equal(db.get('g@g.us', 'missing', 'def'), 'def')
})
await test('DB stat counts', () => {
  const db = new DB(path.join(tmp, 'db4.json'))
  db.stat('ping'); db.stat('ping')
  assert.equal(db.data.stats.ping, 2)
})

// ── lib/store ────────────────────────────────────────────────────────────
const { MessageStore, TTLCache } = await import('../lib/store.js')
await test('MessageStore is bounded and keyed by chat|id', () => {
  const s = new MessageStore(2)
  const m = (chat, id) => ({ key: { remoteJid: chat, id }, message: { conversation: id } })
  s.set(m('a', '1')); s.set(m('a', '2')); s.set(m('b', '3'))
  assert.equal(s.get({ remoteJid: 'a', id: '1' }), undefined)
  assert.equal(s.get({ remoteJid: 'b', id: '3' }).message.conversation, '3')
})
await test('TTLCache expires', async () => {
  const c = new TTLCache(10)
  c.set('x', 1)
  assert.equal(c.get('x'), 1)
  await new Promise((r) => setTimeout(r, 25))
  assert.equal(c.get('x'), undefined)
})

// ── lib/util ─────────────────────────────────────────────────────────────
const util = await import('../lib/util.js')
await test('util helpers', () => {
  assert.equal(util.num('52199:5@lid'), '52199')
  assert.equal(util.toJid('+52 199 961 25657'), '5219996125657@s.whatsapp.net')
  assert.equal(util.parseOnOff('ON'), true)
  assert.equal(util.parseOnOff('nope'), null)
  assert.match(util.formatDuration(3725), /1h 2m 5s/)
})
await test('unwrap opens view-once and isViewOnce detects it', () => {
  const wrapped = { viewOnceMessageV2: { message: { imageMessage: { caption: 'x' } } } }
  assert.equal(util.isViewOnce(wrapped), true)
  assert.equal(util.unwrap(wrapped).imageMessage.caption, 'x')
})

// ── lib/context ──────────────────────────────────────────────────────────
const { buildContext } = await import('../lib/context.js')
await test('buildContext parses commands and sender ids', async () => {
  const app = { config: { prefix: '.', owners: ['447000000000'] }, db: { user: () => ({}) }, getGroup: async () => null }
  const sock = { user: { id: '999:1@s.whatsapp.net' }, botId: 'main' }
  const m = { key: { remoteJid: '123@g.us', participant: '111:2@lid', participantAlt: '447000000000@s.whatsapp.net' }, message: { extendedTextMessage: { text: '.ping hello world' } }, pushName: 'J' }
  const ctx = buildContext({ sock, m, app })
  assert.equal(ctx.command, 'ping')
  assert.deepEqual(ctx.args, ['hello', 'world'])
  assert.equal(ctx.query, 'hello world')
  assert.equal(ctx.sender, '447000000000')
  assert.equal(ctx.isOwner, true)
  assert.equal(ctx.isGroup, true)
})
await test('buildContext ignores bot self for sub-bots', () => {
  const app = { config: { prefix: '.', owners: ['447000000000'] }, db: { user: () => ({}) } }
  const sock = { user: { id: '999:1@s.whatsapp.net' }, botId: 'sub-x' }
  const m = { key: { remoteJid: '777@s.whatsapp.net', fromMe: true }, message: { conversation: 'hi' } }
  assert.equal(buildContext({ sock, m, app }).isOwner, false)
})

// ── lib/session-guard ────────────────────────────────────────────────────
const { installSessionGuard } = await import('../lib/session-guard.js')
await test('session guard refreshes and retries once', async () => {
  let calls = 0
  const refreshed = []
  const sock = {
    assertSessions: async (jids, force) => refreshed.push([jids, force]),
    sendMessage: async () => {
      calls++
      if (calls === 1) throw Object.assign(new Error('No sessions'), { name: 'SessionError' })
      return 'sent'
    },
  }
  installSessionGuard(sock, { log: () => {} })
  assert.equal(await sock.sendMessage('1@s.whatsapp.net', {}), 'sent')
  assert.equal(calls, 2)
  assert.deepEqual(refreshed, [[['1@s.whatsapp.net'], true]])
})
await test('session guard rethrows other errors', async () => {
  const sock = { sendMessage: async () => { throw new Error('boom') } }
  installSessionGuard(sock, { log: () => {} })
  await assert.rejects(() => sock.sendMessage('1@s.whatsapp.net', {}), /boom/)
})

// ── lib/rpg ──────────────────────────────────────────────────────────────
const { rpg, rpgg } = await import('../lib/rpg.js')
await test('rpg emoticon lookup', () => {
  assert.equal(rpg.emoticon('10 diamond'), '💎 Diamond')
  assert.equal(rpgg.emoticon('health'), '❤️')
  assert.equal(rpg.emoticon('nothing here'), '')
})

// ── lib/plugins ─────────────────────────────────────────────────────────
const { PluginManager } = await import('../lib/plugins.js')
await test('PluginManager loads object plugins and dispatches', async () => {
  const dir = path.join(tmp, 'plugins')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'demo.js'), `
export default {
  name: 'demo', commands: ['demo'], category: 'test',
  async run(ctx) { ctx.calls.push('run:' + ctx.command) },
  async onMessage(ctx) { ctx.calls.push('msg') },
  events: { 'messages.upsert': async ({ data }) => { globalThis.__event = data.type } },
}
`)
  const app = {
    config: { prefix: '.', owners: [] },
    log: { info() {}, warn() {}, error() {}, debug() {}, child() { return this } },
    db: { data: { users: {} }, getGlobal: (_k, d) => d, user: () => ({}), stat() {} },
    store: { map: new Map() },
    groupCache: { get() {}, set() {}, delete() {} },
    bots: new Map(),
  }
  app.plugins = new PluginManager(dir, app)
  await app.plugins.loadAll()
  assert.equal(app.plugins.plugins.size, 1)

  const calls = []
  await app.plugins.handle({
    isStatus: false, isOwner: false, senderIds: ['1@s.whatsapp.net'], sender: '1',
    command: 'demo', isGroup: false, pushName: 'T', calls,
    reply: async () => {}, isAdmin: async () => false, isBotAdmin: async () => false, app,
  })
  assert.deepEqual(calls, ['msg', 'run:demo'])

  await app.plugins.emit('messages.upsert', { type: 'notify' }, {})
  assert.equal(globalThis.__event, 'notify')
  app.plugins.watcher?.close()
})

console.log(`\n${passed} tests passed${process.exitCode ? ' (with failures)' : ''}`)
// Force exit: fs.watch handles from the plugin manager can keep the loop alive.
process.exit(process.exitCode ?? 0)

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PluginManager } from '../lib/plugins.js'

const log = { info() {}, warn() {}, error() {}, debug() {} }
const db = () => ({
  data: { users: {} },
  getGlobal: (k, d) => d,
  get: (jid, k, d) => d,
  set() {}, stat() {}, save() {}, user: () => ({}),
})

function makeCtx(overrides = {}) {
  const replies = []
  return {
    replies,
    command: 'hello', isStatus: false, isOwner: false, senderIds: ['1'], sender: '1',
    isGroup: false, pushName: '',
    reply: async (text) => { replies.push(typeof text === 'string' ? text : text.text) },
    isAdmin: async () => false, isBotAdmin: async () => false,
    ...overrides,
  }
}

async function withManager(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fang-plugins-'))
  for (const [name, code] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), code)
  const manager = new PluginManager(dir, { log, db: db() })
  await manager.loadAll()
  t.after(() => { manager.close(); fs.rmSync(dir, { recursive: true, force: true }) })
  return manager
}

test('PluginManager loads plugins and registers commands', async (t) => {
  const manager = await withManager(t, {
    'a.js': `export default { name: 'a', commands: ['hello', 'hi'], run: async (ctx) => ctx.reply('hi there') }`,
  })
  assert.equal(manager.plugins.size, 1)
  assert.deepEqual([...manager.commands.keys()].sort(), ['hello', 'hi'])

  const ctx = makeCtx()
  await manager.handle(ctx)
  assert.deepEqual(ctx.replies, ['hi there'])
})

test('PluginManager enforces ownerOnly', async (t) => {
  const manager = await withManager(t, {
    'o.js': `export default { name: 'o', commands: ['owner'], ownerOnly: true, run: async (ctx) => ctx.reply('ran') }`,
  })
  const denied = makeCtx({ command: 'owner' })
  await manager.handle(denied)
  assert.deepEqual(denied.replies, ['Owner only.'])

  const allowed = makeCtx({ command: 'owner', isOwner: true })
  await manager.handle(allowed)
  assert.deepEqual(allowed.replies, ['ran'])
})

test('PluginManager skips unknown commands and legacy function plugins', async (t) => {
  const manager = await withManager(t, {
    'legacy.js': `module.exports = async () => {}`,
  })
  assert.equal(manager.plugins.size, 0)

  const ctx = makeCtx({ command: 'nope' })
  await manager.handle(ctx)
  assert.deepEqual(ctx.replies, [])
})

test('PluginManager reports a plugin error instead of crashing', async (t) => {
  const manager = await withManager(t, {
    'bad.js': `export default { name: 'bad', commands: ['bad'], run: async () => { throw new Error('boom') } }`,
  })
  const ctx = makeCtx({ command: 'bad' })
  await manager.handle(ctx)
  assert.match(ctx.replies[0], /boom/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import help from '../plugins/help.js'

const manager = {
  plugins: new Map([
    ['a.js', { name: 'a', category: 'games', commands: ['ping', 'pong'], run() {} }],
    ['b.js', { name: 'b', category: 'tools', commands: ['calc'], run() {} }],
    ['c.js', { name: 'c', category: 'owner', commands: ['secret'], ownerOnly: true, run() {} }],
    ['d.js', { name: 'd', category: 'nsfw', commands: ['adult'], run() {} }],
  ]),
  commands: new Map([['calc', { name: 'b', commands: ['calc'], description: 'math', usage: 'calc 1+1' }]]),
}
const config = { prefix: '.', name: 'Fang', owners: ['123'], author: 'A', repo: 'https://example.com' }
const app = { startedAt: Date.now() - 60_000, db: { data: { users: { 1: {} } } } }

async function run(query = '', isOwner = false) {
  const replies = []
  await help.run({
    config, plugins: manager, query, app, botId: 'main', isOwner,
    sender: '123', senderJid: '123@s.whatsapp.net',
    user: () => ({ xp: 100, coins: 5, bank: 0, warns: 0, premium: false }),
    reply: async (t) => replies.push(t),
  })
  return replies.join('\n')
}

test('menu renders the header, user stats, read-more and one box per category', async () => {
  const out = await run()
  assert.match(out, /\*Fang\*/)
  assert.match(out, /USER INFO/)
  assert.match(out, /Level:\* 2/) // levelOf(100)
  assert.ok(out.includes('\u200E'.repeat(10)), 'read-more marker present')
  assert.match(out, /<GAMES>/)
  assert.match(out, /<TOOLS>/)
  assert.match(out, /\.ping/)
  assert.match(out, /\.calc/)
})

test('owner-only and NSFW commands are hidden from non-owners', async () => {
  const out = await run()
  assert.doesNotMatch(out, /\.secret/)
  assert.doesNotMatch(out, /\.adult/)
})

test('owners see every category', async () => {
  const out = await run('', true)
  assert.match(out, /<OWNER>/)
  assert.match(out, /\.secret/)
  assert.match(out, /<NSFW>/)
  assert.match(out, /\.adult/)
})

test('help <command> shows the details', async () => {
  const out = await run('.calc')
  assert.match(out, /\*\.calc\*/)
  assert.match(out, /Usage: \.calc 1\+1/)
})

test('help <unknown>', async () => {
  assert.equal(await run('nope'), 'Unknown command.')
})

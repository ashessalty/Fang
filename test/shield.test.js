import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DB } from '../lib/db.js'
import shield from '../plugins/auto/shield.js'

function fakeDb(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fang-shield-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return new DB(path.join(dir, 'db.json'))
}

function fakeCtx(db, { jid = 'g1@g.us', text = 'you okoa idiot', admin = false, botAdmin = true } = {}) {
  const sent = []
  return {
    app: { db }, jid, isGroup: true, isOwner: false, isStatus: false,
    m: { key: { fromMe: false, remoteJid: jid, id: 'x1' } },
    text, sender: '254700000001', senderJid: '254700000001@s.whatsapp.net',
    isAdmin: async () => admin,
    isBotAdmin: async () => botAdmin,
    sock: {
      sendMessage: async (j, msg) => sent.push({ j, msg }),
      groupParticipantsUpdate: async () => sent.push({ kicked: true }),
    },
    send: async (msg) => sent.push({ j: jid, msg }),
    reply: async (msg) => sent.push({ j: jid, msg }),
    sent,
  }
}

test('badword list and antitoxic flag survive a restart (fresh DB over same file)', (t) => {
  const db = fakeDb(t)
  db.set('g1@g.us', 'antitoxic', true)
  db.set('g1@g.us', 'badwords', ['okoa', 'mimi'])
  db.flush()

  const reloaded = new DB(db.file) // what a restart does
  assert.equal(reloaded.get('g1@g.us', 'antitoxic'), true)
  assert.deepEqual(reloaded.get('g1@g.us', 'badwords', []), ['okoa', 'mimi'])
})

test('shield enforces the reloaded list: deletes the message and warns', async (t) => {
  const db = fakeDb(t)
  db.set('g1@g.us', 'antitoxic', true)
  db.set('g1@g.us', 'badwords', ['okoa'])
  db.flush()
  const ctx = fakeCtx(new DB(db.file))
  await shield.onMessage(ctx)

  const deletes = ctx.sent.filter((s) => s.msg?.delete)
  const warns = ctx.sent.filter((s) => typeof s.msg?.text === 'string' && /watch your language/i.test(s.msg.text))
  assert.equal(deletes.length, 1)
  assert.equal(warns.length, 1)
  // the warning count lives in the live db (written on the debounce like every other stat)
  assert.equal(ctx.app.db.get('g1@g.us', 'warns', {})['254700000001'], 1)
})

test('clean messages and group admins are left alone', async (t) => {
  const db = fakeDb(t)
  db.set('g1@g.us', 'antitoxic', true)
  db.set('g1@g.us', 'badwords', ['okoa'])
  db.flush()

  const clean = fakeCtx(new DB(db.file), { text: 'jambo vema' })
  await shield.onMessage(clean)
  assert.equal(clean.sent.length, 0)

  const admin = fakeCtx(new DB(db.file), { admin: true })
  await shield.onMessage(admin)
  assert.equal(admin.sent.length, 0)
})

test('badword add writes through immediately (no debounce window)', async (t) => {
  const db = fakeDb(t)
  const ctx = fakeCtx(db)
  ctx.command = 'badword'
  ctx.args = ['add', 'Okoa']
  ctx.config = { prefix: '.' }
  await shield.run(ctx)
  // read from a second DB instance without any flush call in between
  const reloaded = new DB(db.file)
  assert.deepEqual(reloaded.get('g1@g.us', 'badwords', []), ['okoa'])
})
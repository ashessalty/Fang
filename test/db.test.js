import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DB } from '../lib/db.js'

function tempFile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fang-db-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return path.join(dir, 'db.json')
}

test('DB reads, writes and reloads', (t) => {
  const file = tempFile(t)
  const db = new DB(file)

  assert.equal(db.get('chat1', 'missing', 'def'), 'def')
  db.set('chat1', 'welcome', true)
  db.setGlobal('prefix', '!')

  db.flush()
  assert.ok(fs.existsSync(file))
  assert.ok(!fs.existsSync(`${file}.tmp`))

  const again = new DB(file)
  assert.equal(again.get('chat1', 'welcome'), true)
  assert.equal(again.getGlobal('prefix'), '!')
})

test('DB user records get the base fields and keep existing ones', (t) => {
  const db = new DB(tempFile(t))
  const user = db.user('123')
  assert.equal(user.coins, 100)
  assert.equal(user.language, 'en') // baseUser overrides the legacy template
  assert.equal(typeof user.health, 'number') // from the legacy template

  user.coins = 5
  assert.equal(db.user('123').coins, 5) // same record, not reset
})

test('DB survives a corrupt file by starting empty', (t) => {
  const file = tempFile(t)
  fs.writeFileSync(file, '{not json')
  const db = new DB(file)
  assert.deepEqual(db.data.chats, {})
})

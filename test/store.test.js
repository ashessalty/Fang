import test from 'node:test'
import assert from 'node:assert/strict'
import { MessageStore, TTLCache } from '../lib/store.js'

const msg = (id, jid = '1@s.whatsapp.net') => ({ key: { id, remoteJid: jid }, message: { conversation: id } })

test('MessageStore keeps the newest messages and evicts the oldest', () => {
  const store = new MessageStore(2)
  store.set(msg('a'))
  store.set(msg('b'))
  store.set(msg('c'))
  assert.equal(store.map.size, 2)
  assert.equal(store.get(msg('a').key), undefined)
  assert.equal(store.get(msg('c').key).message.conversation, 'c')
})

test('MessageStore re-setting a message refreshes its position', () => {
  const store = new MessageStore(2)
  store.set(msg('a'))
  store.set(msg('b'))
  store.set(msg('a'))
  store.set(msg('c'))
  assert.equal(store.get(msg('b').key), undefined)
  assert.ok(store.get(msg('a').key))
})

test('MessageStore ignores messages without a key id', () => {
  const store = new MessageStore(2)
  store.set({})
  store.set(null)
  assert.equal(store.map.size, 0)
})

test('TTLCache expires entries and supports delete', () => {
  const cache = new TTLCache(-1) // already expired
  cache.set('k', 'v')
  assert.equal(cache.get('k'), undefined)

  const live = new TTLCache(60_000)
  live.set('k', 'v')
  assert.equal(live.get('k'), 'v')
  live.delete('k')
  assert.equal(live.get('k'), undefined)
})

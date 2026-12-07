import test from 'node:test'
import assert from 'node:assert/strict'
import { buildContext } from '../lib/context.js'

const app = {
  config: { prefix: '.', owners: ['111'] },
  db: { user: () => ({}) },
  getGroup: async () => ({ participants: [] }),
  log: {},
}
const sock = (over = {}) => ({ user: { id: '999:1@s.whatsapp.net', lid: '888@lid' }, botId: 'main', ...over })
const msg = (over = {}) => ({
  key: { remoteJid: '1203@g.us', participant: '222@lid', participantAlt: '333@s.whatsapp.net', fromMe: false, id: 'X' },
  message: { conversation: '.hello world' },
  pushName: 'Bob',
  ...over,
})

test('group message: command, args and LID/phone ids', () => {
  const ctx = buildContext({ sock: sock(), m: msg(), app })
  assert.equal(ctx.isGroup, true)
  assert.equal(ctx.command, 'hello')
  assert.deepEqual(ctx.args, ['world'])
  assert.equal(ctx.text, '.hello world')
  assert.equal(ctx.sender, '333') // the phone number is preferred over the LID
  assert.equal(ctx.senderJid, '222@lid') // primary JID
  assert.deepEqual(ctx.senderIds, ['222', '333'])
  assert.equal(ctx.isOwner, false)
})

test('private message without a prefix has no command', () => {
  const m = msg({ key: { remoteJid: '444@s.whatsapp.net', fromMe: false, id: 'Y' }, message: { conversation: 'hola' } })
  const ctx = buildContext({ sock: sock(), m, app })
  assert.equal(ctx.isGroup, false)
  assert.equal(ctx.command, null)
  assert.equal(ctx.sender, '444')
})

test('fromMe on the main bot counts as owner', () => {
  const m = msg({ key: { remoteJid: '444@s.whatsapp.net', fromMe: true, id: 'Z' } })
  const ctx = buildContext({ sock: sock(), m, app })
  assert.equal(ctx.isOwner, true)
})

test('configured owner numbers are owners', () => {
  const m = msg({ key: { remoteJid: '111@s.whatsapp.net', fromMe: false, id: 'W' } })
  const ctx = buildContext({ sock: sock(), m, app })
  assert.equal(ctx.isOwner, true)
})

test('status broadcast is detected', () => {
  const m = msg({ key: { remoteJid: 'status@broadcast', participant: '555@s.whatsapp.net', fromMe: false, id: 'S' } })
  const ctx = buildContext({ sock: sock(), m, app })
  assert.equal(ctx.isStatus, true)
  assert.equal(ctx.sender, '555')
})

test('quoted message is unwrapped', () => {
  const m = msg({
    message: {
      extendedTextMessage: {
        text: '.save',
        contextInfo: { quotedMessage: { conversation: 'hi' }, participant: '666@s.whatsapp.net', stanzaId: 'Q' },
      },
    },
  })
  const ctx = buildContext({ sock: sock(), m, app })
  assert.equal(ctx.command, 'save')
  assert.equal(ctx.quoted.text, 'hi')
  assert.equal(ctx.quoted.sender, '666@s.whatsapp.net')
  assert.equal(ctx.quoted.key.id, 'Q')
})

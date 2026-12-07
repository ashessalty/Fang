import test from 'node:test'
import assert from 'node:assert/strict'
import { num, toJid, ts, unwrap, isViewOnce, mediaContent, parseOnOff, formatDuration, pick, rand } from '../lib/util.js'

test('num strips the device and server parts', () => {
  assert.equal(num('12345:3@s.whatsapp.net'), '12345')
  assert.equal(num('12345@lid'), '12345')
  assert.equal(num(''), '')
  assert.equal(num(undefined), '')
})

test('toJid keeps digits only', () => {
  assert.equal(toJid('+54 9 11-5555-1234'), '5491155551234@s.whatsapp.net')
})

test('ts reads numeric and string timestamps', () => {
  assert.equal(ts({ messageTimestamp: 123 }), 123)
  assert.equal(ts({ messageTimestamp: '456' }), 456)
  assert.equal(ts({}), 0)
})

test('unwrap peels wrapper messages', () => {
  const inner = { conversation: 'hello' }
  assert.deepEqual(unwrap({ ephemeralMessage: { message: inner } }), inner)
  assert.deepEqual(unwrap({ viewOnceMessageV2: { message: { documentWithCaptionMessage: { message: inner } } } }), inner)
  assert.deepEqual(unwrap(null), {})
  assert.deepEqual(unwrap(inner), inner)
})

test('isViewOnce detects the wrapper variants', () => {
  assert.equal(isViewOnce({ viewOnceMessageV2: { message: {} } }), true)
  assert.equal(isViewOnce({ ephemeralMessage: { message: { viewOnceMessage: { message: {} } } } }), true)
  assert.equal(isViewOnce({ conversation: 'hi' }), false)
  assert.equal(isViewOnce(), false)
})

test('mediaContent builds send payloads', () => {
  const buf = Buffer.from('x')
  assert.deepEqual(mediaContent('imageMessage', {}, buf, 'cap'), { image: buf, caption: 'cap' })
  assert.deepEqual(mediaContent('audioMessage', { mimetype: 'audio/ogg', ptt: true }, buf), { audio: buf, mimetype: 'audio/ogg', ptt: true })
  assert.deepEqual(mediaContent('documentMessage', { mimetype: 'application/pdf' }, buf), { document: buf, mimetype: 'application/pdf', fileName: 'file' })
  assert.equal(mediaContent('conversation', {}, buf), null)
})

test('parseOnOff understands the usual words', () => {
  assert.equal(parseOnOff('on'), true)
  assert.equal(parseOnOff('YES'), true)
  assert.equal(parseOnOff('Off'), false)
  assert.equal(parseOnOff('0'), false)
  assert.equal(parseOnOff('maybe'), null)
  assert.equal(parseOnOff(), null)
})

test('formatDuration formats days to seconds', () => {
  assert.equal(formatDuration(3661), '1h 1m 1s')
  assert.equal(formatDuration(59), '59s')
  assert.equal(formatDuration(86400), '1d 0s')
})

test('pick and rand stay in range', () => {
  assert.equal(pick(['only']), 'only')
  for (let i = 0; i < 50; i++) {
    const n = rand(3, 7)
    assert.ok(n >= 3 && n <= 7)
  }
})

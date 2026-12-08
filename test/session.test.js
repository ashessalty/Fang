import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import {
  encodeSessionBundle, decodeSessionBundle, readSessionFiles,
  writeSessionFiles, importSessionBundle, validateNumber,
} from '../lib/session-bundle.js'
import { sessionMessage } from '../lib/pair-site.js'

const sampleFiles = () => ({
  'creds.json': JSON.stringify({ noiseKey: 'x', registered: true }),
  'pre-key-1.json': '{"keyId":1}',
  'app-state-sync-key-Ab_c-.json': '{"k":"v"}',
  'identity.key.json': '{"public":"b3Jr"}',
})

test('plain bundle round-trips through encode/decode', () => {
  const id = encodeSessionBundle(sampleFiles())
  assert.ok(id.startsWith('FANG1P.'))
  assert.deepEqual(decodeSessionBundle(id), sampleFiles())
})

test('encrypted bundle needs the key and rejects a wrong one', () => {
  const id = encodeSessionBundle(sampleFiles(), 'sekret')
  assert.ok(id.startsWith('FANG1E.'))
  assert.deepEqual(decodeSessionBundle(id, 'sekret'), sampleFiles())
  assert.throws(() => decodeSessionBundle(id), /FANG_SESSION_KEY/)
  assert.throws(() => decodeSessionBundle(id, 'wrong'), /decrypt/)
})

test('tampered or malformed IDs are rejected', () => {
  assert.throws(() => decodeSessionBundle(''), /empty/)
  assert.throws(() => decodeSessionBundle(null), /empty/)
  assert.throws(() => decodeSessionBundle('hello'), /prefix/)
  // valid prefix, garbage payload → gzip must fail
  assert.throws(() => decodeSessionBundle('FANG1P.' + Buffer.from('not gzip').toString('base64url')), /gzip/)
  // flip a byte inside a real bundle → CRC/JSON must catch it
  const id = encodeSessionBundle(sampleFiles())
  const mid = Math.floor(id.length / 2)
  const broken = id.slice(0, mid) + (id[mid] === 'A' ? 'B' : 'A') + id.slice(mid + 1)
  assert.throws(() => decodeSessionBundle(broken))
})

test('path traversal and unsafe file names are rejected on encode and decode', () => {
  assert.throws(() => encodeSessionBundle({ '../escape.json': '{}' }), /unsafe session file name/)
  assert.throws(() => encodeSessionBundle({ 'a/b.json': '{}' }), /unsafe session file name/)
  // a hand-crafted bundle smuggling a traversal name past encode()
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify({ v: 1, files: { '..\\evil.json': '{}' } })))
  assert.throws(() => decodeSessionBundle('FANG1P.' + gz.toString('base64url')), /unsafe session file name/)
})

test('writeSessionFiles + readSessionFiles skip .tmp artifacts', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fang-session-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  writeSessionFiles(dir, sampleFiles())
  fs.writeFileSync(path.join(dir, 'creds.json.tmp'), 'half-written')
  fs.writeFileSync(path.join(dir, 'creds.json.bak'), '{"old":true}')
  const files = readSessionFiles(dir)
  assert.deepEqual(files, { ...sampleFiles(), 'creds.json.bak': '{"old":true}' })
})

test('importSessionBundle writes files and demands creds.json', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fang-import-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  assert.equal(importSessionBundle(encodeSessionBundle(sampleFiles()), dir), 4)
  assert.deepEqual(readSessionFiles(dir), sampleFiles())
  assert.throws(
    () => importSessionBundle(encodeSessionBundle({ 'x.json': '{}' }), dir),
    /creds\.json/,
  )
})

test('sessionMessage carries the ID and the right import instructions', () => {
  const encrypted = sessionMessage('254732647560', 'FANG1E.abc', true)
  assert.ok(encrypted.includes('FANG1E.abc'))
  assert.ok(encrypted.includes('254732647560'))
  assert.ok(encrypted.includes('FANG_SESSION_KEY'))
  const plain = sessionMessage('254732647560', 'FANG1P.abc', false)
  assert.ok(plain.includes('FANG1P.abc'))
  assert.ok(!plain.includes('FANG_SESSION_KEY'))
})

test('real-world auth file names with @ + = are accepted', () => {
  const files = {
    'creds.json': '{}',
    'sender-key-120363404452185732@g.us--115994886406232_1--0.json': '{}',
    'app-state-sync-key-Ab+c=d.json': '{}',
  }
  assert.deepEqual(decodeSessionBundle(encodeSessionBundle(files)), files)
})

test('validateNumber normalises and bounds phone numbers', () => {
  assert.equal(validateNumber('254732647560'), '254732647560')
  assert.equal(validateNumber('+254 732-647 560'), '254732647560')
  assert.equal(validateNumber('0044 7911 123456'), '447911123456') // exit code dropped
  assert.equal(validateNumber('12345'), null)        // too short
  assert.equal(validateNumber('1234567890123456'), null) // too long
  assert.equal(validateNumber('abcdefgh'), null)
  assert.equal(validateNumber(''), null)
  assert.equal(validateNumber(null), null)
  assert.equal(validateNumber(undefined), null)
})
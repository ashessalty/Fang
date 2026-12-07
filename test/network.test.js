import test from 'node:test'
import assert from 'node:assert/strict'
import { PROXY_RE, redact } from '../lib/network.js'

test('PROXY_RE accepts the supported schemes and rejects the rest', () => {
  for (const u of ['http://h:1', 'https://h', 'socks4://h:1', 'socks5://h', 'socks5h://u:p@h:1080']) {
    assert.ok(PROXY_RE.test(u), u)
  }
  assert.equal(PROXY_RE.test('ftp://h'), false)
  assert.equal(PROXY_RE.test('host:1080'), false)
})

test('redact hides proxy credentials', () => {
  assert.equal(redact('socks5://user:pass@host:1080'), 'socks5://user:***@host:1080')
  assert.equal(redact('http://host:3128'), 'http://host:3128')
  assert.equal(redact(), '')
})

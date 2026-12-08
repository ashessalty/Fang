// ============================================================
//  session-bundle.js — a WhatsApp session in one string
//
//  A Baileys session is the multi-file auth folder (creds.json +
//  the signal keys). This module packs that folder into a single
//  self-contained string so it can be carried between machines:
//  the Fang pair site (lib/pair-site.js) issues them, and any
//  Fang install can import one (FANG_SESSION_ID env var or the
//  .sessionid owner command).
//
//  Format:
//    FANG1P.<base64url>                gzip(JSON { v, files })
//    FANG1E.<base64url>                AES-256-GCM(gzip(JSON { v, files }))
//                                      key = sha256(key string)
//
//  The encrypted variant (site sets SITE_KEY) makes a leaked
//  session ID useless without FANG_SESSION_KEY. The plain variant
//  is for operators who keep the site private: the ID itself is
//  the secret, exactly like the QR code.
// ============================================================

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import zlib from 'node:zlib'

const PREFIX_PLAIN = 'FANG1P.'
const PREFIX_ENCRYPTED = 'FANG1E.'
const MAX_INPUT = 8 * 1024 * 1024      // base64 chars we are willing to decode
const MAX_EXPANDED = 32 * 1024 * 1024  // JSON size after gunzip (zip-bomb guard)
const MAX_FILES = 4096
// Baileys' fixFileName() guarantees auth file names never contain /, \ or :
// (they are mangled to __ and -), so anything outside this set is an attack.
// The allowed set still carries @ (group JIDs in sender-key ids), + and =
// (standard base64 in app-state-sync-key ids), which real sessions need.
const NAME_RE = /^[A-Za-z0-9._@+=-]+$/

function assertSafeName(name) {
  if (typeof name !== 'string' || !NAME_RE.test(name) || name === '.' || name === '..' || name.includes('..')) {
    throw new Error(`unsafe session file name: ${JSON.stringify(name)}`)
  }
}

/**
 * Read an auth folder into { fileName: text }. `.tmp` files are in-flight
 * write artifacts and are skipped; `.bak` files are kept because Baileys
 * falls back to them when the primary file is unreadable.
 */
export function readSessionFiles(dir) {
  const files = {}
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith('.tmp')) continue
    files[entry.name] = fs.readFileSync(path.join(dir, entry.name), 'utf8')
  }
  return files
}

/** Write { fileName: text } into dir (created if missing). Names are validated. */
export function writeSessionFiles(dir, files) {
  fs.mkdirSync(dir, { recursive: true })
  for (const [name, content] of Object.entries(files)) {
    assertSafeName(name)
    fs.writeFileSync(path.join(dir, name), content)
  }
}

/** Pack a session folder into a session ID string. `key` selects AES-256-GCM. */
export function encodeSessionBundle(files, key) {
  if (!files || typeof files !== 'object' || Array.isArray(files) || !Object.keys(files).length) {
    throw new Error('session bundle needs at least one file')
  }
  for (const name of Object.keys(files)) assertSafeName(name)
  const json = JSON.stringify({ v: 1, files })
  const gz = zlib.gzipSync(Buffer.from(json, 'utf8'))
  if (!key) return PREFIX_PLAIN + gz.toString('base64url')
  const k = crypto.createHash('sha256').update(String(key)).digest()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', k, iv)
  const enc = Buffer.concat([cipher.update(gz), cipher.final()])
  return PREFIX_ENCRYPTED + Buffer.concat([iv, enc, cipher.getAuthTag()]).toString('base64url')
}

/**
 * Unpack a session ID string back into { fileName: text }.
 * Throws on anything malformed, tampered with, or unsafe.
 */
export function decodeSessionBundle(id, key) {
  const text = String(id ?? '').trim()
  if (!text) throw new Error('empty session ID')
  if (text.length > MAX_INPUT) throw new Error('session ID too large')
  const encrypted = text.startsWith(PREFIX_ENCRYPTED)
  if (!encrypted && !text.startsWith(PREFIX_PLAIN)) {
    throw new Error('missing FANG1P./FANG1E. prefix')
  }
  const buf = Buffer.from(text.slice(encrypted ? PREFIX_ENCRYPTED.length : PREFIX_PLAIN.length), 'base64url')

  let data
  if (encrypted) {
    if (!key) throw new Error('this session ID is encrypted: set FANG_SESSION_KEY to the site\'s SITE_KEY')
    if (buf.length < 28) throw new Error('truncated encrypted bundle')
    const k = crypto.createHash('sha256').update(String(key)).digest()
    const decipher = crypto.createDecipheriv('aes-256-gcm', k, buf.subarray(0, 12))
    decipher.setAuthTag(buf.subarray(buf.length - 16))
    try {
      data = Buffer.concat([decipher.update(buf.subarray(12, buf.length - 16)), decipher.final()])
    } catch {
      throw new Error('could not decrypt the session ID (wrong FANG_SESSION_KEY?)')
    }
  } else {
    data = buf
  }

  let json
  try {
    json = zlib.gunzipSync(data, { maxOutputLength: MAX_EXPANDED }).toString('utf8')
  } catch {
    throw new Error('session ID is not valid gzip data (corrupt or tampered?)')
  }
  let parsed
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('session ID does not contain valid JSON')
  }
  if (!parsed || parsed.v !== 1 || !parsed.files || typeof parsed.files !== 'object' || Array.isArray(parsed.files)) {
    throw new Error('unknown session bundle shape')
  }
  const names = Object.keys(parsed.files)
  if (names.length > MAX_FILES) throw new Error('session bundle has too many files')
  const files = {}
  for (const name of names) {
    assertSafeName(name)
    if (typeof parsed.files[name] !== 'string') throw new Error(`session file ${name} is not text`)
    files[name] = parsed.files[name]
  }
  return files
}

/**
 * Decode + write in one step; returns the number of files written.
 * The bundle must contain creds.json, i.e. it must be a real session.
 */
export function importSessionBundle(id, dir, key) {
  const files = decodeSessionBundle(id, key)
  if (!files['creds.json']) throw new Error('bundle has no creds.json — not a WhatsApp session')
  writeSessionFiles(dir, files)
  return Object.keys(files).length
}

/**
 * Sanity-check a phone number as typed on the pair site: anything the user
 * entered (+, spaces, dashes) is reduced to digits, a leading "00"
 * (international exit code) is dropped, and 6-15 digits is the E.164 band.
 * Returns the digits, or null when it cannot be a number.
 */
export function validateNumber(input) {
  let digits = String(input ?? '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  return /^\d{6,15}$/.test(digits) ? digits : null
}
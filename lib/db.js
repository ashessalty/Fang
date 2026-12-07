import fs from 'node:fs'
import path from 'node:path'
import { dick } from '../constants.js'

// Base fields used by the 2.0 plugins; the rest comes from the legacy `dick`
// template (RPG inventory, stats, pets...) so ported RPG plugins find them.
// `afk` and `language` override the legacy values on purpose.
const baseUser = {
  name: '', coins: 100, bank: 0, xp: 0, warns: 0, lastDaily: 0, lastWork: 0,
  banned: false, premium: false, afk: null, language: 'en',
}
const clone = (value) => (value && typeof value === 'object' ? structuredClone(value) : value)

// Tiny JSON store: per-chat settings, global settings, per-user records. Debounced writes.
export class DB {
  #timer = null
  #dirty = false
  constructor(file) {
    this.file = file
    this.data = {}
    try { this.data = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
    for (const k of ['chats', 'global', 'users', 'stats']) this.data[k] ??= {}
  }
  get(jid, key, def = false) { return this.data.chats[jid]?.[key] ?? def }
  set(jid, key, val) { (this.data.chats[jid] ??= {})[key] = val; this.save() }
  getGlobal(key, def = false) { return this.data.global[key] ?? def }
  setGlobal(key, val) { this.data.global[key] = val; this.save() }
  // user records are keyed by phone number (or LID number when that is all we know)
  user(id) {
    const user = (this.data.users[id] ??= {})
    for (const [key, value] of Object.entries({ ...dick, ...baseUser })) {
      if (user[key] === undefined) user[key] = clone(value)
    }
    return user
  }
  stat(name) { this.data.stats[name] = (this.data.stats[name] ?? 0) + 1; this.save() }
  save() {
    this.#dirty = true
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => this.flush(), 500)
  }
  // Write now, atomically (temp file + rename) so a crash can't leave a half-written
  // database. Also called on exit, so pending changes are never lost.
  flush() {
    clearTimeout(this.#timer)
    this.#timer = null
    if (!this.#dirty) return
    this.#dirty = false
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    const tmp = `${this.file}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2))
    fs.renameSync(tmp, this.file)
  }
}

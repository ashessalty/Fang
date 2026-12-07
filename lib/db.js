import fs from 'node:fs'
import path from 'node:path'

// Tiny JSON store: per-chat settings, global settings, per-user records. Debounced writes.
export class DB {
  #timer = null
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
    return (this.data.users[id] ??= {
      name: '', coins: 100, bank: 0, xp: 0, warns: 0, lastDaily: 0, lastWork: 0,
      banned: false, premium: false, afk: null,
    })
  }
  stat(name) { this.data.stats[name] = (this.data.stats[name] ?? 0) + 1; this.save() }
  save() {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => {
      fs.mkdirSync(path.dirname(this.file), { recursive: true })
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2))
    }, 500)
  }
}

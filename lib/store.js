// Baileys 7 has no built-in store, so we keep a small bounded message cache.
// It backs getMessage (retries + poll decryption), antidelete and quoting.
export class MessageStore {
  constructor(max = 3000) { this.max = max; this.map = new Map() }
  #k(key) { return `${key.remoteJid}|${key.id}` }
  set(m) {
    if (!m?.key?.id) return
    const k = this.#k(m.key)
    this.map.delete(k)
    this.map.set(k, m)
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value)
  }
  get(key) { return this.map.get(this.#k(key)) }
}

export class TTLCache {
  constructor(ttl = 300000) { this.ttl = ttl; this.map = new Map() }
  get(k) {
    const e = this.map.get(k)
    if (!e) return undefined
    if (e.exp < Date.now()) { this.map.delete(k); return undefined }
    return e.v
  }
  set(k, v) { this.map.set(k, { v, exp: Date.now() + this.ttl }) }
  delete(k) { this.map.delete(k) }
}

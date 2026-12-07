export const num = (jid = '') => String(jid).split('@')[0].split(':')[0]
export const toJid = (n) => `${String(n).replace(/\D/g, '')}@s.whatsapp.net`
export const ts = (m) => Number(m.messageTimestamp?.toString?.() ?? m.messageTimestamp ?? 0)

// Strip wrapper messages (disappearing, view-once, doc-with-caption) to reach the real content
export function unwrap(message) {
  let m = message
  for (let i = 0; i < 5 && m; i++) {
    const next =
      m.ephemeralMessage?.message ?? m.viewOnceMessage?.message ??
      m.viewOnceMessageV2?.message ?? m.viewOnceMessageV2Extension?.message ??
      m.documentWithCaptionMessage?.message
    if (!next) break
    m = next
  }
  return m ?? {}
}

export function isViewOnce(msg = {}) {
  const inner = msg.ephemeralMessage?.message ?? msg
  return !!(inner.viewOnceMessage || inner.viewOnceMessageV2 || inner.viewOnceMessageV2Extension)
}

export const mediaTypes = {
  imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio',
  documentMessage: 'document', stickerMessage: 'sticker',
}

// Build sendMessage content from a downloaded media buffer
export function mediaContent(type, body, buffer, caption) {
  const kind = mediaTypes[type]
  if (!kind) return null
  const c = { [kind]: buffer }
  if (caption && ['image', 'video', 'document'].includes(kind)) c.caption = caption
  if (kind === 'audio') { c.mimetype = body.mimetype; c.ptt = !!body.ptt }
  if (kind === 'video' && body.gifPlayback) c.gifPlayback = true
  if (kind === 'document') { c.mimetype = body.mimetype; c.fileName = body.fileName ?? 'file' }
  return c
}

export function parseOnOff(v = '') {
  v = v.toLowerCase()
  if (['on', 'true', '1', 'enable', 'yes'].includes(v)) return true
  if (['off', 'false', '0', 'disable', 'no'].includes(v)) return false
  return null
}

export function formatDuration(sec) {
  sec = Math.floor(sec)
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60), s = sec % 60
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`, `${s}s`].filter(Boolean).join(' ')
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
export const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min

// fetch wrapper: honours the global (proxy) dispatcher, has a timeout, and gives readable errors
export async function http(url, { buffer = false, json = true, headers, timeout = 20000, ...init } = {}) {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 FANG', ...headers }, signal: AbortSignal.timeout(timeout), ...init })
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200)
    throw new Error(`HTTP ${res.status} from ${new URL(url).host}${body ? `: ${body}` : ''}`)
  }
  return buffer ? Buffer.from(await res.arrayBuffer()) : json ? res.json() : res.text()
}

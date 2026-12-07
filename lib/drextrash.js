// Client for the Trashcore API (https://api.drextrash.online): a free,
// key-less REST API with AI, downloaders, search, social, sports, anime,
// tools, fun and image-effect endpoints. The catalog mirrors its docs.
import { catalog } from './drextrash-catalog.js'

export { catalog }
export const DREXTRASH_BASE = 'https://api.drextrash.online'

const all = () => catalog.flatMap((c) => c.endpoints.map((e) => ({ ...e, category: c.id })))

/** Finds an endpoint by full path, trailing path, name or name fragment. */
export function findEndpoint(term) {
  const t = String(term || '').toLowerCase().replace(/^\/+/, '')
  if (!t) return null
  const list = all()
  return (
    list.find((e) => e.path.toLowerCase() === `/${t}`) ||
    list.find((e) => e.path.toLowerCase().endsWith(`/${t}`)) ||
    list.find((e) => e.name.toLowerCase() === t) ||
    list.find((e) => e.name.toLowerCase().includes(t)) ||
    null
  )
}

/**
 * Calls an endpoint and returns { kind, ... }:
 *   { kind: 'json', data } | { kind: 'text', data }
 *   { kind: 'image'|'audio', buffer, mime }
 */
export async function call(endpoint, params = {}) {
  const url = new URL(endpoint.path, DREXTRASH_BASE)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }

  const res = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 FANG' },
    signal: AbortSignal.timeout(90_000),
  })
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200)
    throw new Error(`HTTP ${res.status} from ${url.pathname}${body ? `: ${body}` : ''}`)
  }

  const type = res.headers.get('content-type') || ''
  if (/^image\//i.test(type)) return { kind: 'image', buffer: Buffer.from(await res.arrayBuffer()), mime: type }
  if (/^audio\//i.test(type)) return { kind: 'audio', buffer: Buffer.from(await res.arrayBuffer()), mime: type }

  const text = await res.text()
  try {
    return { kind: 'json', data: JSON.parse(text) }
  } catch {
    return { kind: 'text', data: text }
  }
}

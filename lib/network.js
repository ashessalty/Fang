import { HttpsProxyAgent } from 'https-proxy-agent'
import { Agent, ProxyAgent, setGlobalDispatcher } from 'undici'

// Socks support is optional (only loaded when a socks proxy is configured).
let SocksProxyAgent = null
let socksDispatcher = null
try {
  ;({ SocksProxyAgent } = await import('socks-proxy-agent'))
  ;({ socksDispatcher } = await import('fetch-socks'))
} catch {
  // Packages not installed: http(s) proxies still work, socks throws below.
}

export const PROXY_RE = /^(https?|socks4|socks5h?):\/\//i
export const redact = (url = '') => url.replace(/\/\/([^:@/]+):([^@]+)@/, '//$1:***@')

/**
 * Route everything through `url` (or direct when falsy):
 *  - the returned { agent, fetchAgent } go to Baileys (websocket + its HTTP calls)
 *  - the undici global dispatcher covers every fetch() in FANG (downloads, AI, APIs)
 */
export function applyProxy(url) {
  if (!url) { setGlobalDispatcher(new Agent()); return {} }
  const u = new URL(url)
  const socks = u.protocol.startsWith('socks')

  if (socks) {
    if (!SocksProxyAgent || !socksDispatcher) {
      throw new Error('socks proxy support requires: npm install socks-proxy-agent fetch-socks')
    }
    const agent = new SocksProxyAgent(url)
    setGlobalDispatcher(socksDispatcher({
      type: u.protocol.startsWith('socks4') ? 4 : 5,
      host: u.hostname,
      port: Number(u.port) || 1080,
      userId: u.username ? decodeURIComponent(u.username) : undefined,
      password: u.password ? decodeURIComponent(u.password) : undefined,
    }))
    return { agent, fetchAgent: agent }
  }

  const agent = new HttpsProxyAgent(url)
  setGlobalDispatcher(new ProxyAgent(url))
  return { agent, fetchAgent: agent }
}

export async function publicIp() {
  const r = await fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(10000) })
  return (await r.json()).ip
}

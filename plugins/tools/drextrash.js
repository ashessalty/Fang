import { catalog, findEndpoint, call } from '../../lib/drextrash.js'

const MAX_OUTPUT = 12_000
const CHUNK = 3_500

// Split by code point: a fixed-length regex slice can cut an emoji in half.
const chunks = (text) => {
  const out = []
  let buf = ''
  for (const ch of text) {
    if (buf.length + ch.length > CHUNK) { out.push(buf); buf = '' }
    buf += ch
  }
  if (buf) out.push(buf)
  return out.length ? out : [text]
}

export default {
  name: 'drextrash', commands: ['dt', 'dapi'], category: 'tools', cooldown: 5,
  description: 'Call any Trashcore API endpoint (https://api.drextrash.online)',
  usage: 'dt | dt <category> | dt <endpoint> [k=v ...] | dt /ai/gpt?prompt=Hello',

  async run(ctx) {
    const { prefix } = ctx.config
    const [first, ...rest] = ctx.args

    // Overview
    if (!first) {
      const total = catalog.reduce((n, c) => n + c.endpoints.length, 0)
      return ctx.reply(
        `*Trashcore API* - ${total} endpoints, no key needed\n\n` +
          catalog.map((c) => `${prefix}dt ${c.id} (${c.endpoints.length})`).join('\n') +
          `\n\nUse ${prefix}dt <endpoint> [args] - e.g. ${prefix}dt gpt Hello\n` +
          `Or a raw path: ${prefix}dt /tools/weather?city=London`,
      )
    }

    // Category listing
    const category = catalog.find((c) => c.id === first.toLowerCase())
    if (category) {
      return ctx.reply(
        `*${category.name}*\n` +
          category.endpoints
            .map((e) => `${prefix}dt ${e.path.slice(1)}${e.params.length ? ' <' + e.params.join('> <') + '>' : ''} - ${e.desc}`)
            .join('\n'),
      )
    }

    // Endpoint: inline query (?a=b) + explicit k=v + positional args by
    // documented parameter order.
    let term = first
    const params = {}
    const qi = term.indexOf('?')
    if (qi >= 0) {
      for (const [k, v] of new URLSearchParams(term.slice(qi + 1))) params[k] = v
      term = term.slice(0, qi)
    }

    const endpoint = findEndpoint(term) ?? (term.startsWith('/') ? { path: term, name: term, params: [] } : null)
    if (!endpoint) return ctx.reply(`Unknown endpoint. Send ${prefix}dt to see the categories.`)

    const positional = []
    for (const arg of rest) {
      const pair = arg.match(/^([a-z0-9_]+)=(.*)$/i)
      if (pair) params[pair[1]] = pair[2]
      else positional.push(arg)
    }
    ;(endpoint.params || []).forEach((name, i) => {
      if (positional[i] !== undefined && params[name] === undefined) params[name] = positional[i]
    })

    const label = endpoint.path + (Object.keys(params).length ? ' ' + Object.entries(params).map(([k, v]) => `${k}=${v}`).join(' ') : '')
    try {
      const res = await call(endpoint, params)
      if (res.kind === 'image') return ctx.reply({ image: res.buffer })
      if (res.kind === 'audio') return ctx.reply({ audio: res.buffer, mimetype: res.mime })

      let text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data, null, 2)
      if (text.length > MAX_OUTPUT) text = text.slice(0, MAX_OUTPUT) + '\n… (truncated)'
      for (const part of chunks(text)) await ctx.reply('```' + part + '```')
    } catch (err) {
      await ctx.reply(`API error (${label}): ${err.message}`)
    }
  },
}

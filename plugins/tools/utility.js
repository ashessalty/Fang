import QRCode from 'qrcode'

// ---- safe calculator: a small recursive-descent parser, no eval ----
const consts = { pi: Math.PI, e: Math.E }
const fns = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil }

export function calc(src) {
  const clean = src.toLowerCase().replace(/\s+/g, '').replaceAll('×', '*').replaceAll('÷', '/')
  const tokens = clean.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|[-+*/%^(),]/g) ?? []
  if (!tokens.length || tokens.join('') !== clean) throw new Error('Invalid expression')
  let i = 0
  const peek = () => tokens[i], next = () => tokens[i++]
  const expr = () => { let v = term(); while (peek() === '+' || peek() === '-') { const o = next(), r = term(); v = o === '+' ? v + r : v - r } return v }
  const term = () => { let v = unary(); while (['*', '/', '%'].includes(peek())) { const o = next(), r = unary(); v = o === '*' ? v * r : o === '/' ? v / r : v % r } return v }
  const unary = () => { if (peek() === '-') { next(); return -unary() } if (peek() === '+') { next(); return unary() } return power() }
  const power = () => { const b = atom(); if (peek() === '^') { next(); return b ** unary() } return b }
  const atom = () => {
    const t = next()
    if (t === undefined) throw new Error('Unexpected end')
    if (t === '(') { const v = expr(); if (next() !== ')') throw new Error('Missing )'); return v }
    if (/^[\d.]/.test(t)) return parseFloat(t)
    if (Object.hasOwn(consts, t)) return consts[t]
    if (Object.hasOwn(fns, t)) { if (next() !== '(') throw new Error(`${t} needs ( )`); const a = expr(); if (next() !== ')') throw new Error('Missing )'); return fns[t](a) }
    throw new Error(`Unknown "${t}"`)
  }
  const result = expr()
  if (i < tokens.length) throw new Error('Invalid expression')
  if (!Number.isFinite(result)) throw new Error('Result is not a finite number')
  return Number(result.toPrecision(12))
}

// ---- reminders (persisted, rescheduled after restarts) ----
const UNITS = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }
const scheduled = new Set()
function schedule(app, r) {
  if (scheduled.has(r.id)) return
  scheduled.add(r.id)
  const fire = async () => {
    const sock = app.bots.get(r.botId)?.sock ?? app.bots.get('main')?.sock
    if (!sock) return setTimeout(fire, 15000) // not connected yet, retry
    await sock.sendMessage(r.jid, { text: `⏰ Reminder for @${r.sender}: ${r.text}`, mentions: [`${r.sender}@s.whatsapp.net`] }).catch(() => {})
    app.db.setGlobal('reminders', app.db.getGlobal('reminders', []).filter((x) => x.id !== r.id))
    scheduled.delete(r.id)
  }
  setTimeout(fire, Math.min(Math.max(r.at - Date.now(), 0), 2 ** 31 - 1))
}

export default {
  name: 'utility', category: 'tools', cooldown: 3,
  commands: ['calc', 'qr', 'qrcode', 'time', 'remind'],
  description: 'calc <expression>, qr <text>, time <Area/City>, remind <10m|2h|1d> <text>',
  usage: 'calc (2+3)*4^2 | qr https://example.com | time Asia/Tokyo | remind 30m call mum',
  events: {
    'connection.update': async ({ data, app }) => {
      if (data.connection !== 'open') return
      for (const r of app.db.getGlobal('reminders', [])) schedule(app, r)
    },
  },
  async run(ctx) {
    switch (ctx.command) {
      case 'calc': {
        if (!ctx.query) return ctx.reply(`Usage: ${ctx.config.prefix}calc 2+2*3`)
        try { return ctx.reply(`${ctx.query} = *${calc(ctx.query)}*`) } catch (e) { return ctx.reply(`Can’t calculate that: ${e.message}`) }
      }
      case 'qr':
      case 'qrcode': {
        const text = ctx.query || ctx.quoted?.text
        if (!text) return ctx.reply(`Usage: ${ctx.config.prefix}qr <text or link>`)
        return ctx.reply({ image: await QRCode.toBuffer(text, { width: 512, margin: 2 }) })
      }
      case 'time': {
        const tz = ctx.args[0] ?? 'UTC'
        try { return ctx.reply(`${tz}: ${new Date().toLocaleString('en-GB', { timeZone: tz, dateStyle: 'full', timeStyle: 'long' })}`) }
        catch { return ctx.reply('Unknown time zone. Use names like Europe/London or Asia/Tokyo.') }
      }
      case 'remind': {
        const m = ctx.args[0]?.match(/^(\d+)([smhd])$/i)
        const text = ctx.args.slice(1).join(' ')
        if (!m || !text) return ctx.reply(`Usage: ${ctx.config.prefix}remind 10m <text>  (s, m, h, d)`)
        const ms = Number(m[1]) * UNITS[m[2].toLowerCase()]
        if (ms > 30 * UNITS.d) return ctx.reply('Maximum is 30 days.')
        const r = { id: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, at: Date.now() + ms, jid: ctx.jid, sender: ctx.sender, text, botId: ctx.botId }
        ctx.app.db.setGlobal('reminders', [...ctx.app.db.getGlobal('reminders', []), r])
        schedule(ctx.app, r)
        return ctx.reply(`Okay, I’ll remind you in ${ctx.args[0]}.`)
      }
    }
  },
}

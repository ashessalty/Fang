import { num, parseOnOff } from '../../lib/util.js'
import { warnUser } from '../../lib/moderation.js'

const hits = new Map() // spam tracking: chat|sender -> timestamps
const jidOf = (p) => (typeof p === 'string' ? p : p.phoneNumber ?? p.id)

export default {
  name: 'shield', category: 'auto', groupOnly: true, admin: true,
  commands: ['antitoxic', 'badword', 'antispam', 'antifake'],
  description: 'Group protection: antitoxic on|off, badword add|del|list <word>, antispam on|off, antifake <prefix...>|off',
  usage: 'antitoxic on|off | badword add <word> | antispam on|off | antifake 212 91 | antifake off',

  async onMessage(ctx) {
    if (!ctx.isGroup || ctx.m.key.fromMe || ctx.isOwner) return
    const { db } = ctx.app
    const toxic = db.get(ctx.jid, 'antitoxic'), spam = db.get(ctx.jid, 'antispam')
    if (!toxic && !spam) return
    if (await ctx.isAdmin()) return

    if (toxic && ctx.text) {
      const words = db.get(ctx.jid, 'badwords', [])
      const t = ctx.text.toLowerCase()
      if (words.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t))) {
        if (await ctx.isBotAdmin()) await ctx.sock.sendMessage(ctx.jid, { delete: ctx.m.key })
        const r = await warnUser(ctx, ctx.senderJid)
        return ctx.send({ text: `@${ctx.sender} watch your language. Warning ${r.count}/${r.max}${r.kicked ? ' (removed)' : ''}.`, mentions: [ctx.senderJid] })
      }
    }
    if (spam) {
      const k = `${ctx.jid}|${ctx.sender}`, now = Date.now()
      // drop stale spam entries so the map cannot grow with every sender
      if (hits.size > 500) {
        for (const [key, list] of hits) if (!list.length || now - list.at(-1) > 6000) hits.delete(key)
      }
      const list = (hits.get(k) ?? []).filter((t) => now - t < 6000)
      list.push(now); hits.set(k, list)
      if (list.length >= 7) {
        hits.delete(k)
        const r = await warnUser(ctx, ctx.senderJid)
        return ctx.send({ text: `@${ctx.sender} slow down, that looks like spam. Warning ${r.count}/${r.max}${r.kicked ? ' (removed)' : ''}.`, mentions: [ctx.senderJid] })
      }
    }
  },

  events: {
    // remove people whose number starts with a blocked country prefix as they join
    'group-participants.update': async ({ sock, data, app }) => {
      if (data.action !== 'add') return
      const prefixes = app.db.get(data.id, 'antifake', [])
      if (!prefixes.length) return
      const bad = data.participants.map(jidOf).filter((j) => j?.endsWith('@s.whatsapp.net') && prefixes.some((p) => num(j).startsWith(p)))
      if (bad.length) await sock.groupParticipantsUpdate(data.id, bad, 'remove').catch(() => {})
    },
  },

  async run(ctx) {
    const { db } = ctx.app
    // Moderation settings must survive even a forced kill (Stop-Process,
    // OOM, power loss): write them through instead of waiting for the
    // 500ms debounce. These are rare, human-speed commands, so a
    // synchronous write costs nothing.
    const set = (key, val) => { db.set(ctx.jid, key, val); db.flush() }
    const [a, ...rest] = ctx.args
    switch (ctx.command) {
      case 'antitoxic': case 'antispam': {
        const v = parseOnOff(a)
        if (v === null) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} on|off`)
        set(ctx.command, v)
        return ctx.reply(`${ctx.command} is now ${v ? 'on' : 'off'}.`)
      }
      case 'badword': {
        const words = db.get(ctx.jid, 'badwords', [])
        const w = rest.join(' ').toLowerCase()
        if (a === 'add' && w) set('badwords', [...new Set([...words, w])])
        else if (a === 'del' && w) set('badwords', words.filter((x) => x !== w))
        else if (a !== 'list') return ctx.reply('Usage: badword add|del <word> | badword list')
        return ctx.reply(`Bad words: ${db.get(ctx.jid, 'badwords', []).join(', ') || '(none)'}`)
      }
      case 'antifake': {
        if (a === 'off') { set('antifake', []); return ctx.reply('antifake is off.') }
        const p = ctx.args.map((x) => x.replace(/\D/g, '')).filter(Boolean)
        if (!p.length) return ctx.reply(`antifake: ${db.get(ctx.jid, 'antifake', []).join(', ') || 'off'}\nUsage: antifake 212 91 (country prefixes to block) | off`)
        set('antifake', p)
        return ctx.reply(`New members whose number starts with ${p.join(', ')} will be removed (I must be admin).`)
      }
    }
  },
}

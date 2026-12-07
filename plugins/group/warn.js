import { num } from '../../lib/util.js'
import { warnUser } from '../../lib/moderation.js'

export default {
  name: 'warn', commands: ['warn', 'unwarn', 'warns', 'maxwarn'], category: 'group', groupOnly: true, admin: true,
  description: 'Warn system: warn @user, unwarn @user, warns, maxwarn <n> (auto-remove at the limit)',
  async run(ctx) {
    const { db } = ctx.app
    if (ctx.command === 'warns') {
      const w = Object.entries(db.get(ctx.jid, 'warns', {}))
      return ctx.send({ text: w.length ? w.map(([n, c]) => `@${n}: ${c}`).join('\n') : 'No warnings here.', mentions: w.map(([n]) => `${n}@s.whatsapp.net`) })
    }
    if (ctx.command === 'maxwarn') {
      const n = Number(ctx.args[0])
      if (!(n >= 1 && n <= 20)) return ctx.reply('Usage: maxwarn <1-20>')
      db.set(ctx.jid, 'maxwarns', n)
      return ctx.reply(`Members are removed at ${n} warnings.`)
    }
    const t = ctx.target()
    if (!t) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} @user`)
    if (ctx.command === 'warn') {
      const r = await warnUser(ctx, t)
      return ctx.send({ text: `@${num(t)} warned: ${r.count}/${r.max}${r.kicked ? ' (removed)' : ''}`, mentions: [t] })
    }
    const warns = db.get(ctx.jid, 'warns', {})
    warns[num(t)] = Math.max(0, (warns[num(t)] ?? 0) - 1)
    db.set(ctx.jid, 'warns', warns)
    await ctx.send({ text: `@${num(t)} now has ${warns[num(t)]} warning(s).`, mentions: [t] })
  },
}

import { num } from '../../lib/util.js'

export default {
  name: 'premlist', commands: ['listprem', 'premlist', 'listavip', 'viplista'], category: 'info',
  description: 'List premium users', usage: 'premlist [count]',
  async run(ctx) {
    const users = Object.entries(ctx.app.db.data.users).filter(([, u]) => u.premium || (u.premiumTime ?? 0) > 0)
    if (!users.length) return ctx.reply('No premium users yet.')

    const limit = Math.min(parseInt(ctx.args[0]) || 10, 100, users.length)
    const shown = users.slice(0, limit)
    await ctx.reply(
      ['🎟️ *Premium users*', '', ...shown.map(([id, u]) => `• @${num(id)}${u.premiumTime ? ` (until ${new Date(u.premiumTime).toISOString().slice(0, 10)})` : ''}`)].join('\n'),
      { mentions: shown.map(([id]) => `${num(id)}@s.whatsapp.net`) },
    )
  },
}

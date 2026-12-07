import { num, formatDuration } from '../../lib/util.js'

export default {
  name: 'afk', commands: ['afk'], category: 'general', description: 'Mark yourself away; people who mention you are told', usage: 'afk [reason]',
  async onMessage(ctx) {
    if (ctx.m.key.fromMe) return
    const users = ctx.app.db.data.users
    const me = ctx.senderIds.map((i) => users[i]).find((u) => u?.afk)
    if (me && ctx.command !== 'afk') {
      const mins = formatDuration((Date.now() - me.afk.since) / 1000)
      me.afk = null; ctx.app.db.save()
      await ctx.reply(`Welcome back! You were away for ${mins}.`)
    }
    const who = [...ctx.mentioned, ctx.quoted?.sender].filter(Boolean)
    for (const j of who) {
      const u = users[num(j)]
      if (u?.afk) await ctx.reply(`@${num(j)} is AFK${u.afk.reason ? `: ${u.afk.reason}` : ''} (${formatDuration((Date.now() - u.afk.since) / 1000)} ago)`, { mentions: [j] })
    }
  },
  async run(ctx) {
    ctx.user().afk = { since: Date.now(), reason: ctx.query }
    ctx.app.db.save()
    await ctx.reply(`You are now AFK${ctx.query ? `: ${ctx.query}` : ''}.`)
  },
}

import { num, formatDuration } from '../../lib/util.js'

const COOLDOWN = 2 * 60 * 60_000

export default {
  name: 'rob', commands: ['rob', 'robar'], category: 'rpg',
  description: 'Try to rob another user (2h cooldown)', usage: 'rob @user',
  async run(ctx) {
    const target = ctx.target()
    if (!target) return ctx.reply(`Usage: ${ctx.config.prefix}rob @user`)

    const me = ctx.user()
    const wait = (me.lastrob || 0) + COOLDOWN - Date.now()
    if (wait > 0) return ctx.reply(`Lay low for a bit. Try again in ${formatDuration(wait / 1000)}.`)

    const victim = ctx.app.db.user(num(target))
    if ((victim.coins ?? 0) < 100) return ctx.reply('They are too poor to rob.')

    me.lastrob = Date.now()
    if (Math.random() < 0.5) {
      const fine = Math.min(me.coins, 100)
      me.coins -= fine
      ctx.app.db.save()
      return ctx.send({ text: `🚔 You were caught robbing @${num(target)} and lost ${fine} coins.`, mentions: [target] })
    }

    const loot = Math.floor(victim.coins * (0.1 + Math.random() * 0.2))
    victim.coins -= loot
    me.coins += loot
    ctx.app.db.save()
    await ctx.send({ text: `💰 You robbed *${loot}* coins from @${num(target)}!`, mentions: [target] })
  },
}

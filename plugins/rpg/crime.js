import { formatDuration } from '../../lib/util.js'

const COOLDOWN = 60 * 60_000

export default {
  name: 'crime', commands: ['crime'], category: 'rpg',
  description: 'Commit a crime for coins (1h cooldown)', usage: 'crime',
  async run(ctx) {
    const user = ctx.user()
    const wait = (user.crime || 0) + COOLDOWN - Date.now()
    if (wait > 0) return ctx.reply(`The police are still looking for you. Try again in ${formatDuration(wait / 1000)}.`)

    user.crime = Date.now()
    if (Math.random() < 0.4) {
      const fine = Math.min(user.coins, 50 + Math.floor(Math.random() * 150))
      user.coins -= fine
      ctx.app.db.save()
      return ctx.reply(`🚔 You got caught and paid a ${fine} coin fine.\nWallet: ${user.coins}`)
    }
    const loot = Math.floor(Math.random() * 300) + 50
    user.coins += loot
    ctx.app.db.save()
    await ctx.reply(`🕵️ The crime paid off: *+${loot}* coins.\nWallet: ${user.coins}`)
  },
}

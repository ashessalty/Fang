import { formatDuration } from '../../lib/util.js'

const COOLDOWN = 10 * 60_000

export default {
  name: 'mine', commands: ['minar', 'miming', 'mine'], category: 'rpg',
  description: 'Mine for coins (10 min cooldown)', usage: 'mine',
  async run(ctx) {
    const user = ctx.user()
    const wait = (user.lastmining || 0) + COOLDOWN - Date.now()
    if (wait > 0) return ctx.reply(`You are tired. Try again in ${formatDuration(wait / 1000)}.`)

    const earned = Math.floor(Math.random() * 1000)
    user.coins += earned
    user.lastmining = Date.now()
    ctx.app.db.save()
    await ctx.reply(`⛏️ You mined and found *${earned}* coins!\nWallet: ${user.coins}`)
  },
}

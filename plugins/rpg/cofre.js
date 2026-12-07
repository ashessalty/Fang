import { formatDuration } from '../../lib/util.js'

const DAY = 86_400_000
const CHEST_IMG = 'https://img.freepik.com/vector-gratis/cofre-monedas-oro-piedras-preciosas-cristales-trofeo_107791-7769.jpg?w=2000'

export default {
  name: 'cofre', commands: ['coffer', 'cofre', 'abrircofre', 'cofreabrir'], category: 'rpg',
  description: 'Open the daily chest (24h cooldown)', usage: 'cofre',
  async run(ctx) {
    const user = ctx.user()
    const wait = (user.lastcofre || 0) + DAY - Date.now()
    if (wait > 0) return ctx.reply(`The chest is empty. Come back in ${formatDuration(wait / 1000)}.`)

    const diamonds = Math.floor(Math.random() * 30)
    const tokens = Math.floor(Math.random() * 10)
    const money = Math.floor(Math.random() * 4000)
    const exp = Math.floor(Math.random() * 5000)

    user.limit = (user.limit || 0) + diamonds
    user.money = (user.money || 0) + money
    user.joincount = (user.joincount || 0) + tokens
    user.exp = (user.exp || 0) + exp
    user.lastcofre = Date.now()
    ctx.app.db.save()

    const text = `🎁 *Daily chest*\n\n💎 ${diamonds} diamonds\n🪙 ${tokens} tokens\n👾 ${money} coins\n⚡ ${exp} XP`
    try {
      await ctx.reply({ image: { url: CHEST_IMG }, caption: text })
    } catch {
      await ctx.reply(text)
    }
  },
}

const XP_PER_DIAMOND = 350

export default {
  name: 'shop', commands: ['buy', 'buyall'], category: 'rpg',
  description: 'Buy diamonds (limit) with XP', usage: 'buy <amount> | buyall',
  async run(ctx) {
    const user = ctx.user()
    let count = ctx.command === 'buyall' ? Math.floor((user.exp || 0) / XP_PER_DIAMOND) : parseInt(ctx.args[0]) || 1
    count = Math.max(1, count)

    if ((user.exp || 0) < XP_PER_DIAMOND * count) {
      return ctx.reply(`You need ${XP_PER_DIAMOND * count} XP to buy ${count} 💎 (you have ${user.exp || 0}).`)
    }

    user.exp -= XP_PER_DIAMOND * count
    user.limit = (user.limit || 0) + count
    ctx.app.db.save()
    await ctx.reply(`🛒 Purchase complete!\n\n+${count} 💎\n-${XP_PER_DIAMOND * count} XP\nDiamonds: ${user.limit}`)
  },
}

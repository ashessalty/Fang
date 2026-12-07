const HEAL_PER_POTION = 40

export default {
  name: 'heal', commands: ['heal', 'curar'], category: 'rpg',
  description: 'Use potions to restore health', usage: 'heal [potions]',
  async run(ctx) {
    const user = ctx.user()
    const health = user.health ?? 100
    if (health >= 100) return ctx.reply(`You are already at full health (${health}/100).`)
    if ((user.potion ?? 0) < 1) return ctx.reply('You have no potions.')

    const missing = 100 - health
    const needed = Math.ceil(missing / HEAL_PER_POTION)
    const count = Math.max(1, Math.min(parseInt(ctx.args[0]) || needed, needed, user.potion))
    const healed = Math.min(missing, count * HEAL_PER_POTION)

    user.potion -= count
    user.health = health + healed
    ctx.app.db.save()

    await ctx.reply(`❤️ Healed ${healed} health with ${count} potion(s).\nHealth: ${user.health}/100\nPotions: ${user.potion}`)
  },
}

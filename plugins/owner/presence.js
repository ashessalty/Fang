export default {
  name: 'presence', commands: ['presence'], category: 'owner', ownerOnly: true,
  description: 'Set presence in this chat', usage: 'presence composing|recording|paused|available|unavailable',
  async run(ctx) {
    const t = ctx.args[0]
    if (!['composing', 'recording', 'paused', 'available', 'unavailable'].includes(t))
      return ctx.reply(`Usage: ${ctx.config.prefix}${this.usage}`)
    await ctx.sock.sendPresenceUpdate(t, ['available', 'unavailable'].includes(t) ? undefined : ctx.jid)
    await ctx.react('✅')
  },
}

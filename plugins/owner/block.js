import { num } from '../../lib/util.js'

export default {
  name: 'block', commands: ['block', 'unblock', 'blocklist'], category: 'owner', ownerOnly: true,
  description: 'Block / unblock a user or list the blocklist', usage: 'block|unblock [@user]',
  async run(ctx) {
    if (ctx.command === 'blocklist') {
      const list = (await ctx.sock.fetchBlocklist()) ?? []
      return ctx.reply(list.length ? list.map((j) => `+${num(j)}`).join('\n') : 'Blocklist is empty.')
    }
    const t = ctx.target()
    if (!t) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} @user (or reply / number)`)
    await ctx.sock.updateBlockStatus(t, ctx.command)
    await ctx.react('✅')
  },
}

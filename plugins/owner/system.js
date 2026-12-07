export default {
  name: 'system', commands: ['reload', 'restart', 'mode'], category: 'owner', ownerOnly: true,
  description: 'reload plugins | restart the bot | mode public|private', usage: 'mode public|private',
  async run(ctx) {
    if (ctx.command === 'reload') {
      for (const f of [...ctx.plugins.plugins.keys()]) await ctx.plugins.load(f)
      return ctx.reply(`Reloaded ${ctx.plugins.plugins.size} plugins.`)
    }
    if (ctx.command === 'mode') {
      if (!['public', 'private'].includes(ctx.args[0])) return ctx.reply('Usage: mode public|private')
      ctx.app.db.setGlobal('mode', ctx.args[0])
      return ctx.reply(`Mode: ${ctx.args[0]}${ctx.args[0] === 'private' ? ' (only owners can use the bot)' : ''}`)
    }
    await ctx.reply('Restarting...')
    if (process.send) process.send('restart')
    else setTimeout(() => process.exit(1), 500)
  },
}

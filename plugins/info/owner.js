export default {
  name: 'owner', commands: ['owner', 'creator', 'creador', 'propietario'], category: 'info',
  description: 'Contact the bot owner', usage: 'owner',
  async run(ctx) {
    const main = (ctx.config.owners ?? [])[0]
    const lines = [
      '👑 *Owner*',
      '',
      main ? `• wa.me/${String(main).split('@')[0]}` : '• not configured',
      ctx.config.channel && `📢 Channel: ${ctx.config.channel}`,
      ctx.config.supportGroup && `👥 Group: ${ctx.config.supportGroup}`,
      ctx.config.telegram && `✈️ Telegram: ${ctx.config.telegram}`,
      ctx.config.repo && `💻 Repository: ${ctx.config.repo}`,
    ].filter(Boolean)
    await ctx.reply(lines.join('\n'))
  },
}

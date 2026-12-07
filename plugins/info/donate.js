export default {
  name: 'donate', commands: ['donate', 'donar', 'apoyar', 'donacion', 'apoyo', 'colaborar', 'contribuir'], category: 'info',
  description: 'Support Fang development', usage: 'donate',
  async run(ctx) {
    await ctx.reply('💛 *Support Fang*\n\nYou can buy me a coffee here:\nhttps://www.buymeacoffee.com/midknightmantra')
  },
}

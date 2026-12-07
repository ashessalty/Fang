import crypto from 'node:crypto'

export default {
  name: 'myns', commands: ['myns', 'ceksn'], category: 'rpg',
  description: 'Show the serial number of your JID', usage: 'myns',
  async run(ctx) {
    const sn = crypto.createHash('md5').update(String(ctx.senderJid || '')).digest('hex')
    await ctx.reply(`🔑 *Your serial number*\n\n${sn}`)
  },
}

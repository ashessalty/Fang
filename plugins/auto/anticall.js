import { parseOnOff } from '../../lib/util.js'

export default {
  name: 'anticall', commands: ['anticall'], category: 'auto', ownerOnly: true,
  description: 'Automatically reject incoming calls', usage: 'anticall on|off',
  events: {
    call: async ({ sock, data, app }) => {
      if (!app.db.getGlobal('anticall')) return
      for (const c of data) {
        if (c.status !== 'offer') continue
        await sock.rejectCall(c.id, c.from)
        await sock.sendMessage(c.from, { text: 'Calls are not accepted. Please send a message instead.' })
      }
    },
  },
  async run(ctx) {
    const v = parseOnOff(ctx.args[0])
    if (v === null) return ctx.reply(`Usage: ${ctx.config.prefix}anticall on|off`)
    ctx.app.db.setGlobal('anticall', v)
    await ctx.reply(`anticall is now ${v ? 'on' : 'off'}.`)
  },
}

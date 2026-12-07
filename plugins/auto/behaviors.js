import { parseOnOff } from '../../lib/util.js'

export default {
  name: 'behaviors', commands: ['autoread', 'autotyping'], category: 'auto', ownerOnly: true,
  description: 'Toggle auto-read receipts and the typing indicator on commands', usage: 'autoread|autotyping on|off',
  async onMessage(ctx) {
    if (ctx.m.key.fromMe) return
    const { db } = ctx.app
    if (db.getGlobal('autoread')) await ctx.sock.readMessages([ctx.m.key])
    if (ctx.command && db.getGlobal('autotyping')) await ctx.sock.sendPresenceUpdate('composing', ctx.jid)
  },
  async run(ctx) {
    const v = parseOnOff(ctx.args[0])
    if (v === null) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} on|off`)
    ctx.app.db.setGlobal(ctx.command, v)
    await ctx.reply(`${ctx.command} is now ${v ? 'on' : 'off'}.`)
  },
}

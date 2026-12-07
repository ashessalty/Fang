import { num, parseOnOff } from '../../lib/util.js'

const jidOf = (p) => (typeof p === 'string' ? p : p.id ?? p.phoneNumber)

export default {
  name: 'welcome', commands: ['welcome', 'goodbye', 'setwelcome', 'setgoodbye'], category: 'group', groupOnly: true, admin: true,
  description: 'Welcome / goodbye messages. Custom text may use @user and @group.',
  usage: 'welcome on|off | goodbye on|off | setwelcome Hello @user, welcome to @group!',
  events: {
    'group-participants.update': async ({ sock, data, app }) => {
      const { id, participants, action } = data
      const key = action === 'add' ? 'welcome' : action === 'remove' ? 'goodbye' : null
      if (!key || !app.db.get(id, key)) return
      const jids = participants.map(jidOf).filter(Boolean)
      const subject = (await app.getGroup(sock, id).catch(() => null))?.subject ?? 'the group'
      const tags = jids.map((j) => `@${num(j)}`).join(' ')
      const custom = app.db.get(id, key === 'welcome' ? 'welcomeText' : 'goodbyeText', '')
      const text = custom
        ? custom.replaceAll('@user', tags).replaceAll('@group', subject)
        : action === 'add' ? `Welcome ${tags} to *${subject}*!` : `${tags} left. Goodbye!`
      await sock.sendMessage(id, { text, mentions: jids })
    },
  },
  async run(ctx) {
    const { db } = ctx.app
    if (ctx.command.startsWith('set')) {
      if (!ctx.query) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} <text with @user and @group>`)
      db.set(ctx.jid, ctx.command === 'setwelcome' ? 'welcomeText' : 'goodbyeText', ctx.query)
      return ctx.reply('Saved.')
    }
    const v = parseOnOff(ctx.args[0])
    if (v === null) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} on|off`)
    db.set(ctx.jid, ctx.command, v)
    await ctx.reply(`${ctx.command} is now ${v ? 'on' : 'off'}.`)
  },
}

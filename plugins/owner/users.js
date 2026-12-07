import { num } from '../../lib/util.js'

export default {
  name: 'users', category: 'owner', ownerOnly: true,
  commands: ['ban', 'unban', 'banlist', 'addprem', 'delprem', 'setprefix', 'backup', 'stats'],
  description: 'ban/unban @user, banlist, addprem/delprem @user, setprefix <char>, backup (sends the database), stats',
  async run(ctx) {
    const { db } = ctx.app
    const t = ctx.target()
    const flag = (key, val, label) => {
      if (!t) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} @user`)
      db.user(num(t))[key] = val; db.save()
      return ctx.send({ text: `@${num(t)} ${label}.`, mentions: [t] }, { quoted: ctx.m })
    }
    switch (ctx.command) {
      case 'ban': return flag('banned', true, 'is banned from using the bot')
      case 'unban': return flag('banned', false, 'is unbanned')
      case 'addprem': return flag('premium', true, 'is now premium')
      case 'delprem': return flag('premium', false, 'is no longer premium')
      case 'banlist': {
        const ids = Object.entries(db.data.users).filter(([, u]) => u.banned).map(([id]) => id)
        return ctx.send({ text: ids.length ? ids.map((i) => `@${i}`).join('\n') : 'Nobody is banned.', mentions: ids.map((i) => `${i}@s.whatsapp.net`) })
      }
      case 'setprefix': {
        const p = ctx.args[0]
        if (!p || p.length > 2) return ctx.reply('Usage: setprefix <1-2 characters>')
        ctx.config.prefix = p; db.setGlobal('prefix', p)
        return ctx.reply(`Prefix is now "${p}"`)
      }
      case 'backup': {
        const buf = Buffer.from(JSON.stringify(db.data, null, 2))
        return ctx.reply({ document: buf, mimetype: 'application/json', fileName: `fang-db-${new Date().toISOString().slice(0, 10)}.json` })
      }
      case 'stats': {
        const top = Object.entries(db.data.stats).sort((a, b) => b[1] - a[1]).slice(0, 10)
        return ctx.reply(`Users: ${Object.keys(db.data.users).length}\nTop commands:\n${top.map(([c, n]) => `${ctx.config.prefix}${c}: ${n}`).join('\n') || '(none yet)'}`)
      }
    }
  },
}

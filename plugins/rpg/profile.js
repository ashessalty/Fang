import crypto from 'node:crypto'
import { num } from '../../lib/util.js'

const levelOf = (xp) => Math.floor(Math.sqrt((xp || 0) / 100)) + 1

export default {
  name: 'profile', commands: ['profile', 'perfil', 'me'], category: 'rpg',
  description: 'Show a user profile', usage: 'profile [@user]',
  async run(ctx) {
    const target = ctx.target() || ctx.senderJid
    const id = num(target)
    const u = ctx.app.db.user(id)
    const sn = crypto.createHash('md5').update(id).digest('hex')

    const text = [
      '👤 *Profile*',
      `Name: ${u.name || ctx.pushName || '-'}`,
      `Number: wa.me/${id}`,
      `Level: ${levelOf(u.xp)} (${u.xp ?? 0} XP)`,
      `Wallet: ${u.coins ?? 0} | Bank: ${u.bank ?? 0}`,
      `Warnings: ${u.warns ?? 0}`,
      `Premium: ${u.premium ? 'yes' : 'no'}`,
      `AFK: ${u.afk ? u.afk.reason || 'away' : 'no'}`,
      '',
      `SN: ${sn}`,
    ].join('\n')

    let pp = null
    try {
      pp = await ctx.sock.profilePictureUrl(target, 'image')
    } catch {}
    if (pp) {
      try {
        await ctx.reply({ image: { url: pp }, caption: text })
        return
      } catch {}
    }
    await ctx.reply(text)
  },
}

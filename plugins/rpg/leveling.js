import { parseOnOff } from '../../lib/util.js'

const levelOf = (xp) => Math.floor(Math.sqrt(xp / 100)) + 1
const lastGain = new Map()

export default {
  name: 'leveling', commands: ['rank', 'levelup'], category: 'rpg',
  description: 'Chatting earns XP. rank shows your level; levelup on|off announces level-ups in a group (admins).',
  async onMessage(ctx) {
    if (ctx.m.key.fromMe || !ctx.text || ctx.command) return
    const now = Date.now()
    if (now - (lastGain.get(ctx.sender) ?? 0) < 30_000) return // one XP gain per 30s per user
    lastGain.set(ctx.sender, now)
    if (lastGain.size > 1000) lastGain.delete(lastGain.keys().next().value)
    const u = ctx.user(), before = levelOf(u.xp)
    u.xp += 5 + Math.floor(Math.random() * 11)
    ctx.app.db.save()
    if (levelOf(u.xp) > before && ctx.isGroup && ctx.app.db.get(ctx.jid, 'levelup'))
      await ctx.send({ text: `🎉 @${ctx.sender} reached level ${levelOf(u.xp)}!`, mentions: [ctx.senderJid] })
  },
  async run(ctx) {
    if (ctx.command === 'levelup') {
      if (ctx.isGroup && !ctx.isOwner && !(await ctx.isAdmin())) return ctx.reply('Group admins only.')
      const v = parseOnOff(ctx.args[0])
      if (v === null) return ctx.reply('Usage: levelup on|off')
      ctx.app.db.set(ctx.jid, 'levelup', v)
      return ctx.reply(`Level-up messages ${v ? 'on' : 'off'}.`)
    }
    const u = ctx.user(), lvl = levelOf(u.xp), next = lvl * lvl * 100
    await ctx.reply(`⭐ Level ${lvl}\nXP: ${u.xp}/${next}\nCoins: ${u.coins}`)
  },
}

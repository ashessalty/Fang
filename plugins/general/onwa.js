import { toJid } from '../../lib/util.js'

export default {
  name: 'onwa', commands: ['onwa', 'check'], category: 'general', cooldown: 10,
  description: 'Check which numbers are on WhatsApp', usage: 'onwa <number> [number...]',
  async run(ctx) {
    const nums = ctx.args.filter((a) => /^\+?\d{6,}$/.test(a)).slice(0, 10)
    if (!nums.length) return ctx.reply(`Usage: ${ctx.config.prefix}onwa <number> [number...]`)
    const res = (await ctx.sock.onWhatsApp(...nums.map(toJid))) ?? []
    await ctx.reply(nums.map((n) => {
      const r = res.find((x) => x.jid?.startsWith(n.replace(/\D/g, '')))
      return `+${n.replace(/\D/g, '')}: ${r?.exists ? 'on WhatsApp' : 'not found'}`
    }).join('\n'))
  },
}

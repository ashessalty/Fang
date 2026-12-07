import { parseOnOff } from '../../lib/util.js'
import { toSticker } from '../../lib/media.js'

export default {
  name: 'autosticker', commands: ['autosticker'], category: 'auto',
  description: 'Automatically turn images and short videos sent in this group into stickers',
  usage: 'autosticker on|off',

  async onMessage(ctx) {
    if (!ctx.isGroup || ctx.command || !ctx.app.db.get(ctx.jid, 'autosticker')) return
    if (!['imageMessage', 'videoMessage'].includes(ctx.type)) return
    if (ctx.type === 'videoMessage' && (ctx.body?.seconds ?? 0) > 8) return

    try {
      const sticker = await toSticker(ctx.config, await ctx.download(ctx.m), {
        video: ctx.type === 'videoMessage',
        pack: ctx.config.sticker.pack,
        author: ctx.config.sticker.author,
      })
      await ctx.send({ sticker })
    } catch (err) {
      ctx.log?.warn?.({ err }, 'autosticker failed')
    }
  },

  async run(ctx) {
    const value = parseOnOff(ctx.args[0])
    if (value === null) return ctx.reply(`Usage: ${ctx.config.prefix}autosticker on|off`)
    ctx.app.db.set(ctx.jid, 'autosticker', value)
    await ctx.reply(`autosticker is now ${value ? 'on' : 'off'}.`)
  },
}

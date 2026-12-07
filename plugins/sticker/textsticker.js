import { http } from '../../lib/util.js'
import { toSticker } from '../../lib/media.js'
import { findEndpoint, call } from '../../lib/drextrash.js'

export default {
  name: 'textsticker', commands: ['ttp', 'ttp2'], category: 'sticker', cooldown: 5,
  description: 'Make a sticker from text', usage: 'ttp <text>',
  async run(ctx) {
    const text = ctx.query || ctx.quoted?.text
    if (!text) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} <text>`)

    try {
      const color = ctx.command === 'ttp2' ? 'red' : 'white'
      const res = await call(findEndpoint('/tools/ttp'), { text, color })
      const url = res.data?.result?.result
      if (!url) throw new Error('no image returned')

      const img = await http(url, { buffer: true })
      const sticker = await toSticker(ctx.config, img, {
        pack: ctx.config.sticker.pack,
        author: ctx.config.sticker.author,
      })
      await ctx.reply({ sticker })
    } catch (err) {
      await ctx.reply(`Could not make the sticker: ${err?.message ?? err}`)
    }
  },
}

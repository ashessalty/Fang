import { toSticker, addExif, ffmpeg } from '../../lib/media.js'

const pickSource = (ctx) => {
  const ok = (t) => t === 'imageMessage' || t === 'videoMessage'
  if (ok(ctx.type)) return { msg: ctx.m, type: ctx.type, body: ctx.body }
  if (ok(ctx.quoted?.type)) return { msg: ctx.quoted, type: ctx.quoted.type, body: ctx.quoted.body }
  return null
}

export default {
  name: 'sticker', commands: ['sticker', 's', 'take', 'toimg'], category: 'media', cooldown: 5,
  description: 'Make a sticker from an image/video (add "crop" to fill the square), rename a sticker with take, or turn a sticker back into an image',
  usage: 'sticker [crop] [pack | author] | take pack | author | toimg',
  async run(ctx) {
    const { config } = ctx
    if (ctx.command === 'toimg') {
      const q = ctx.quoted
      if (q?.type !== 'stickerMessage') return ctx.reply('Reply to a sticker.')
      if (q.body.isAnimated) return ctx.reply('Animated stickers can’t be converted yet.')
      const png = await ffmpeg(config, await ctx.download(q), 'webp', 'png')
      return ctx.reply({ image: png })
    }

    if (ctx.command === 'take') {
      const q = ctx.quoted
      if (q?.type !== 'stickerMessage') return ctx.reply('Reply to a sticker.')
      const [pack, author] = ctx.query.split('|').map((s) => s.trim())
      const out = await addExif(await ctx.download(q), pack || config.sticker.pack, author || ctx.pushName || config.sticker.author)
      return ctx.reply({ sticker: out })
    }

    const src = pickSource(ctx)
    if (!src) return ctx.reply('Send or reply to an image or short video.')
    const video = src.type === 'videoMessage'
    if (video && (src.body.seconds ?? 0) > 10) return ctx.reply('Videos must be 10 seconds or shorter.')
    const crop = ctx.args[0]?.toLowerCase() === 'crop'
    const [pack, author] = (crop ? ctx.args.slice(1) : ctx.args).join(' ').split('|').map((s) => s.trim())
    const out = await toSticker(config, await ctx.download(src.msg), { video, crop, pack: pack || undefined, author: author || undefined })
    await ctx.reply({ sticker: out })
  },
}

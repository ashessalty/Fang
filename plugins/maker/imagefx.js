import { ffmpeg } from '../../lib/media.js'

const BLUR = 'boxblur=8:2'
const PIXEL = 'scale=iw/12:ih/12:flags=neighbor,scale=iw*12:ih*12:flags=neighbor'

export default {
  name: 'imagefx',
  commands: ['blur', 'difuminar2', 'pixel', 'pixelar', 'difuminar'],
  category: 'maker',
  description: 'Apply a blur or pixelate effect to a replied image',
  usage: 'blur | pixel (reply to an image)',
  async run(ctx) {
    const src = ctx.quoted?.type === 'imageMessage' ? ctx.quoted : ctx.type === 'imageMessage' ? ctx.m : null
    if (!src) return ctx.reply('Reply to an image.')

    const blur = ['blur', 'difuminar2'].includes(ctx.command)
    try {
      const out = await ffmpeg(ctx.config, await ctx.download(src), 'img', 'jpg', [
        '-vf', blur ? BLUR : PIXEL, '-frames:v', '1',
      ])
      await ctx.reply({ image: out })
    } catch (err) {
      await ctx.reply(`Could not process the image: ${err?.message ?? err}`)
    }
  },
}

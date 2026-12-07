import { ffmpeg } from '../../lib/media.js'

const MEDIA = ['stickerMessage', 'imageMessage', 'videoMessage', 'documentMessage']

export default {
  name: 'tovideo', commands: ['tovideo', 'tomp4', 'mp4', 'togif'], category: 'converter', cooldown: 5,
  description: 'Convert a replied sticker/image into an MP4 video', usage: 'tomp4 (reply to a sticker or image)',
  async run(ctx) {
    const src = ctx.quoted ?? ctx.m
    const type = src === ctx.m ? ctx.type : src.type
    if (!MEDIA.includes(type)) return ctx.reply('Reply to a sticker, image or video.')

    try {
      const input = await ctx.download(src)
      const video = await ffmpeg(ctx.config, input, 'media', 'mp4', [
        '-pix_fmt', 'yuv420p',
        '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=15',
        '-movflags', '+faststart',
      ])
      await ctx.reply({ video, mimetype: 'video/mp4', fileName: 'fang.mp4' })
    } catch (err) {
      await ctx.reply(`Could not convert it: ${err?.message ?? err}`)
    }
  },
}

import { ffmpeg, effects } from '../../lib/media.js'

export default {
  name: 'convert', category: 'media', cooldown: 8,
  commands: ['tomp3', 'tovn', ...Object.keys(effects)],
  description: `Reply to audio/video: tomp3, tovn (voice note), or effects: ${Object.keys(effects).join(', ')}`,
  usage: 'tomp3 | tovn | bass | nightcore | slow | fast | reverse | deep | echo ...',
  async run(ctx) {
    const src = ['audioMessage', 'videoMessage'].includes(ctx.type) ? { msg: ctx.m, body: ctx.body }
      : ['audioMessage', 'videoMessage'].includes(ctx.quoted?.type) ? { msg: ctx.quoted, body: ctx.quoted.body } : null
    if (!src) return ctx.reply('Reply to an audio or video message.')
    if ((src.body.seconds ?? 0) > 300) return ctx.reply('Keep it under 5 minutes.')
    const input = await ctx.download(src.msg)

    if (ctx.command === 'tovn') {
      const ogg = await ffmpeg(ctx.config, input, 'media', 'ogg', ['-vn', '-c:a', 'libopus', '-b:a', '48k', '-ac', '1'])
      return ctx.reply({ audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true })
    }
    const args = ['-vn', ...(effects[ctx.command] ?? []), '-c:a', 'libmp3lame', '-b:a', '128k']
    const mp3 = await ffmpeg(ctx.config, input, 'media', 'mp3', args)
    await ctx.reply({ audio: mp3, mimetype: 'audio/mpeg' })
  },
}

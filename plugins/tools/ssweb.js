import { http } from '../../lib/util.js'

const isImage = (buf) =>
  buf?.length > 3 &&
  ((buf[0] === 0xff && buf[1] === 0xd8) || // JPEG
    (buf[0] === 0x89 && buf[1] === 0x50) || // PNG
    (buf.toString('latin1', 0, 4) === 'GIF8') ||
    (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP'))

export default {
  name: 'ssweb', commands: ['ss', 'ssf', 'ssweb'], category: 'tools', cooldown: 10,
  description: 'Take a screenshot of a website', usage: 'ss <url>',
  async run(ctx) {
    let url = (ctx.args[0] || '').trim()
    if (!url) return ctx.reply(`Usage: ${ctx.config.prefix}ss <url>`)
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`

    try {
      const shot = await http(`https://image.thum.io/get/fullpage/${url}`, { buffer: true, timeout: 60_000 })
      if (!isImage(shot)) throw new Error('the screenshot service did not return an image')
      await ctx.reply({ image: shot })
    } catch (err) {
      await ctx.reply(`Screenshot failed: ${err?.message ?? err}`)
    }
  },
}

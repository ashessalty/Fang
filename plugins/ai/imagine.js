import { http } from '../../lib/util.js'

// Pollinations serves the image directly (the Trashcore /ai/flux endpoint is
// rate limited and returns a tmpfiles page instead of the file).
const IMAGE_URL = (prompt) =>
  `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&model=flux`

const isImage = (buf) =>
  buf?.length > 3 &&
  ((buf[0] === 0xff && buf[1] === 0xd8) ||
    (buf[0] === 0x89 && buf[1] === 0x50) ||
    buf.toString('latin1', 0, 4) === 'GIF8' ||
    buf.toString('latin1', 8, 12) === 'WEBP')

export default {
  name: 'imagine', commands: ['dalle', 'dall-e', 'imagine'], category: 'ai', cooldown: 15,
  description: 'Generate an image from a text prompt', usage: 'imagine <prompt>',
  async run(ctx) {
    const prompt = ctx.query || ctx.quoted?.text
    if (!prompt) return ctx.reply(`Usage: ${ctx.config.prefix}imagine <prompt>`)

    await ctx.react('🎨').catch(() => {})
    try {
      const image = await http(IMAGE_URL(prompt), { buffer: true, timeout: 90_000 })
      if (!isImage(image)) throw new Error('the image service did not return an image')
      await ctx.reply({ image, caption: `🎨 ${prompt}` })
    } catch (err) {
      const message = String(err?.message ?? err)
      if (/402|FREE_LIMIT/.test(message)) {
        return ctx.reply('The image service is busy (free limit: one image every 45s). Try again in a minute.')
      }
      await ctx.reply(`Could not generate the image: ${message}`)
    }
  },
}

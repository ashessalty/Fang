import { mediaContent, mediaTypes } from '../../lib/util.js'

export default {
  name: 'media', commands: ['save', 'once'], category: 'media', cooldown: 5,
  description: 'Re-send quoted media (save) or re-send it as view-once (once)', usage: 'save | once (reply to media)',
  async run(ctx) {
    const q = ctx.quoted
    if (!q || !mediaTypes[q.type]) return ctx.reply('Reply to an image, video, audio, document or sticker.')
    // view-once media is meant to be seen once by its recipient; we don't re-share it
    if (q.viewOnce) return ctx.reply('I don’t re-share view-once media.')
    const content = mediaContent(q.type, q.body, await ctx.download(q), q.body.caption)
    if (ctx.command === 'once') content.viewOnce = true
    await ctx.reply(content)
  },
}

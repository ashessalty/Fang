import { findEndpoint, call } from '../../lib/drextrash.js'

export default {
  name: 'yts', commands: ['ytsearch', 'yts', 'searchyt', 'buscaryt', 'videosearch', 'audiosearch'], category: 'search', cooldown: 5,
  description: 'Search YouTube', usage: 'yts <query>',
  async run(ctx) {
    const q = ctx.query || ctx.quoted?.text
    if (!q) return ctx.reply(`Usage: ${ctx.config.prefix}yts <query>`)

    try {
      const res = await call(findEndpoint('/search/youtube'), { q, limit: 10 })
      const results = res.data?.result?.results ?? []
      if (!results.length) return ctx.reply('No results.')

      const text = results.map((v, i) => `*${i + 1}. ${v.title}*\n${v.channel ?? ''}${v.duration ? ` · ${v.duration}` : ''}\n${v.url}`).join('\n\n')
      const thumb = results[0]?.thumbnail
      if (thumb) {
        try {
          await ctx.reply({ image: { url: thumb }, caption: text })
          return
        } catch {
          // Fall back to text if the thumbnail can't be sent.
        }
      }
      await ctx.reply(text)
    } catch (err) {
      await ctx.reply(`YouTube search failed: ${err?.message ?? err}`)
    }
  },
}

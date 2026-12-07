import { findEndpoint, call } from '../../lib/drextrash.js'

export default {
  name: 'anime', commands: ['anime', 'animeinfo'], category: 'search', cooldown: 5,
  description: 'Search anime information', usage: 'anime <title>',
  async run(ctx) {
    const q = ctx.query || ctx.quoted?.text
    if (!q) return ctx.reply(`Usage: ${ctx.config.prefix}anime <title>`)

    try {
      const res = await call(findEndpoint('/anime/search'), { q, limit: 1 })
      const a = res.data?.result?.results?.[0]
      if (!a) return ctx.reply('No anime found.')

      const text = [
        `🎬 *${a.title}*`,
        a.format && `Type: ${a.format}`,
        a.status && `Status: ${String(a.status).replaceAll('_', ' ')}`,
        `Episodes: ${a.episodes ?? '?'}`,
        `Duration: ${a.duration_minutes ?? '?'} min`,
        a.studio && `Studio: ${a.studio}`,
        `Year: ${a.year ?? '?'}`,
        `Score: ${a.score ?? '?'} / 100`,
        `Popularity: ${a.popularity ?? '?'}`,
        a.genres?.length && `Genres: ${a.genres.join(', ')}`,
        a.next_episode?.episode && `Next episode: ${a.next_episode.episode} (${a.next_episode.airs_at?.slice(0, 10) ?? '?'})`,
        a.url,
      ].filter(Boolean).join('\n')

      if (a.cover) {
        try {
          await ctx.reply({ image: { url: a.cover }, caption: text })
          return
        } catch {
          // Fall back to text if the cover can't be sent.
        }
      }
      await ctx.reply(text)
    } catch (err) {
      await ctx.reply(`Anime search failed: ${err?.message ?? err}`)
    }
  },
}

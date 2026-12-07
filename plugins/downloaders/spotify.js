import { findEndpoint, call } from '../../lib/drextrash.js'

export default {
  name: 'spotify', commands: ['spotify', 'sp'], category: 'downloaders', cooldown: 8,
  description: 'Search Spotify and send the track info with a 30s preview',
  usage: 'spotify <song or artist>',
  async run(ctx) {
    const q = ctx.query || ctx.quoted?.text
    if (!q) return ctx.reply(`Usage: ${ctx.config.prefix}spotify <song>`)

    try {
      const res = await call(findEndpoint('/search/spotify'), { q, limit: 1 })
      const t = res.data?.result?.[0]
      if (!t) return ctx.reply('No track found.')

      const text = `🎧 *${t.title}*\nArtist: ${t.artist}\nAlbum: ${t.album ?? '-'}\nDuration: ${t.duration ?? '-'}\n${t.deezer_url ?? ''}`.trim()
      if (t.cover) {
        try {
          await ctx.reply({ image: { url: t.cover }, caption: text })
        } catch {
          await ctx.reply(text)
        }
      } else {
        await ctx.reply(text)
      }

      if (t.preview_url) {
        await ctx.reply({ audio: { url: t.preview_url }, mimetype: 'audio/mpeg' }).catch(() => {})
      }
    } catch (err) {
      await ctx.reply(`Spotify search failed: ${err?.message ?? err}`)
    }
  },
}

import { findEndpoint, call } from '../../lib/drextrash.js'

export default {
  name: 'lyrics', commands: ['lirik', 'lyrics', 'lyric', 'letra'], category: 'search', cooldown: 5,
  description: 'Find the lyrics of a song', usage: 'lyrics <song or artist>',
  async run(ctx) {
    const q = ctx.query || ctx.quoted?.text
    if (!q) return ctx.reply(`Usage: ${ctx.config.prefix}lyrics <song>`)

    try {
      const res = await call(findEndpoint('/lyrics'), { q })
      const d = res.data?.result
      if (!d?.lyrics) return ctx.reply('No lyrics found.')

      const header = `🎵 *${d.title ?? q}*${d.artist ? ` - ${d.artist}` : ''}\n\n`
      await ctx.reply((header + d.lyrics).slice(0, 12_000))
    } catch (err) {
      await ctx.reply(`Lyrics lookup failed: ${err?.message ?? err}`)
    }
  },
}

import fs from 'node:fs'
import { Shazam } from 'node-shazam'
import { tmpPath } from '../../lib/media.js'
import { findEndpoint, call } from '../../lib/drextrash.js'

const shazam = new Shazam()

export default {
  name: 'whatmusic', commands: ['whatmusic', 'shazam', 'quemusica', 'quemusicaes'], category: 'tools', cooldown: 10,
  description: 'Identify the song in a replied audio/video and find it on YouTube',
  usage: 'whatmusic (reply to an audio or video message)',
  async run(ctx) {
    const q = ctx.quoted ?? ctx.m
    const type = q === ctx.m ? ctx.type : q.type
    const body = q === ctx.m ? ctx.body : q.body
    if (!/^(audioMessage|videoMessage)$/.test(type)) return ctx.reply('Reply to an audio or video message.')
    if ((body?.seconds ?? 0) > 60) return ctx.reply('Keep it under a minute for a good match.')

    const file = tmpPath(type === 'audioMessage' ? 'ogg' : 'mp4')
    try {
      fs.writeFileSync(file, await ctx.download(q))
      const result = type === 'audioMessage'
        ? await shazam.fromFilePath(file, false, 'en')
        : await shazam.fromVideoFile(file, false, 'en')
      const track = result?.track
      if (!track) return ctx.reply('I could not recognize that song.')

      const title = [track.title, track.subtitle].filter(Boolean).join(' - ')
      await ctx.reply([
        `🎵 *${track.title ?? 'Unknown'}*`,
        `Artist: ${track.subtitle ?? '?'}`,
        track.genres?.primary && `Genre: ${track.genres.primary}`,
      ].filter(Boolean).join('\n'))

      if (track.images?.coverart) {
        await ctx.reply({ image: { url: track.images.coverart } }).catch(() => {})
      }

      try {
        const search = await call(findEndpoint('/search/youtube'), { q: title, limit: 1 })
        const first = search.data?.result?.results?.[0]
        if (first?.url) await ctx.reply(`▶️ ${first.title}\n${first.url}`)
      } catch {
        // The song was identified; the YouTube search is only a bonus.
      }
    } catch (err) {
      await ctx.reply(`Could not identify that: ${err?.message ?? err}`)
    } finally {
      fs.rmSync(file, { force: true })
    }
  },
}

import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { run } from '../../lib/media.js'

let running = 0 // downloads in flight (keeps a small box from melting)

export default {
  name: 'download', commands: ['dl', 'mp3', 'play'], category: 'media', cooldown: 20,
  description: 'Download with yt-dlp (YouTube, TikTok, Instagram, X, Facebook, SoundCloud and ~1000 more sites). Requires yt-dlp + ffmpeg installed.',
  usage: 'dl <url> | mp3 <url> | play <song name>',
  async run(ctx) {
    const { bin, maxMB, maxMinutes } = ctx.config.ytdlp
    const q = ctx.query || ctx.quoted?.text
    if (!q) return ctx.reply(`Usage: ${ctx.config.prefix}${this.usage}`)
    const isUrl = /^https?:\/\/\S+$/i.test(q.trim())
    if (ctx.command !== 'play' && !isUrl) return ctx.reply('Send a link (http/https).')
    if (running >= 2) return ctx.reply('I’m busy with other downloads, try again in a minute.')

    const audio = ctx.command !== 'dl'
    const target = isUrl ? q.trim() : `ytsearch1:${q}`
    const dir = path.join(os.tmpdir(), `fang-${crypto.randomBytes(5).toString('hex')}`)
    const args = [
      '--no-playlist', '--no-warnings', '--max-filesize', `${maxMB}M`,
      '--match-filter', `duration <=? ${maxMinutes * 60}`,
      '--no-simulate', '--print', 'title', '--print', 'after_move:filepath',
      '-o', path.join(dir, '%(id)s.%(ext)s'),
      ...(ctx.app.currentProxy ? ['--proxy', ctx.app.currentProxy] : []),
      ...(audio ? ['-x', '--audio-format', 'mp3', '--audio-quality', '5']
                : ['-f', `bv*[filesize<${maxMB}M][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b`, '--merge-output-format', 'mp4']),
      target,
    ]
    running++
    try {
      await ctx.react('⏳')
      const out = (await run(bin, args)).trim().split('\n')
      const file = out.at(-1), title = out[0]
      if (!file || !(await fs.stat(file).catch(() => null))) return ctx.reply('Nothing was downloaded (too long, too large, or unavailable).')
      const buf = await fs.readFile(file)
      await ctx.reply(audio ? { audio: buf, mimetype: 'audio/mpeg', fileName: `${title}.mp3` } : { video: buf, caption: title })
      await ctx.react('✅')
    } catch (err) {
      const msg = String(err?.message ?? err).trim().split('\n').filter(Boolean).at(-1) ?? 'unknown error'
      await ctx.reply(`Download failed: ${msg}`).catch(() => {})
    } finally {
      running--
      await fs.rm(dir, { recursive: true, force: true })
    }
  },
}

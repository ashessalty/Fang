import { ffmpeg } from '../../lib/media.js'

const OCR_URL = 'https://api.ocr.space/parse/image'

export default {
  name: 'ocr', commands: ['ocr', 'totexto'], category: 'tools', cooldown: 8,
  description: 'Extract the text from a replied image (OCR)',
  usage: 'ocr [lang] (reply to an image)',
  async run(ctx) {
    const src = ctx.type === 'imageMessage' ? ctx.m : ctx.quoted?.type === 'imageMessage' ? ctx.quoted : null
    if (!src) return ctx.reply('Reply to an image.')

    try {
      // Normalize to PNG so every input (jpeg/png/webp) is accepted.
      const png = await ffmpeg(ctx.config, await ctx.download(src), 'img', 'png', ['-frames:v', '1'])
      const form = new FormData()
      form.append('file', new Blob([png], { type: 'image/png' }), 'image.png')
      form.append('language', (ctx.args[0] || 'eng').toLowerCase())

      const res = await fetch(OCR_URL, {
        method: 'POST',
        headers: { apikey: process.env.OCR_API_KEY || 'helloworld' },
        body: form,
        signal: AbortSignal.timeout(60_000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      const json = await res.json()
      if (json.IsErroredOnProcessing) throw new Error([].concat(json.ErrorMessage || 'OCR failed').join(' '))

      const text = (json.ParsedResults?.map((r) => r.ParsedText).join('\n') ?? '').trim()
      if (!text) return ctx.reply('No text found in that image.')
      await ctx.reply(text.slice(0, 4000))
    } catch (err) {
      await ctx.reply(`OCR failed: ${err?.message ?? err}`)
    }
  },
}

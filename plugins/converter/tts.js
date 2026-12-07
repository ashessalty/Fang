import { http } from '../../lib/util.js'

const MAX = 200

export default {
  name: 'tts', commands: ['tts', 'tts3'], category: 'converter', cooldown: 5,
  description: 'Convert text to speech', usage: 'tts [lang] <text>',
  async run(ctx) {
    let text = ctx.query || ctx.quoted?.text || ''
    let lang = 'en'
    const first = ctx.args[0] || ''
    if (/^[a-z]{2}$/i.test(first) && ctx.args.length > 1) {
      lang = first.toLowerCase()
      text = ctx.args.slice(1).join(' ')
    }
    if (!text) return ctx.reply(`Usage: ${ctx.config.prefix}tts [lang] <text>`)
    if (text.length > MAX) return ctx.reply(`Text is too long (max ${MAX} characters).`)

    try {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`
      const audio = await http(url, { buffer: true, headers: { 'user-agent': 'Mozilla/5.0' } })
      await ctx.reply({ audio, mimetype: 'audio/mpeg' })
    } catch (err) {
      await ctx.reply(`Could not generate the audio: ${err?.message ?? err}`)
    }
  },
}

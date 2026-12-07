import { http } from '../../lib/util.js'

export default {
  name: 'translate', commands: ['translate', 'traducir', 'trad'], category: 'tools',
  description: 'Translate text (the source language is auto-detected)',
  usage: 'translate <lang> <text> | translate <text> (defaults to es)',
  async run(ctx) {
    const args = ctx.args
    if (!args.length) {
      return ctx.reply(
        `Usage: ${ctx.config.prefix}translate <lang> <text>\n` +
        `Languages: https://cloud.google.com/translate/docs/languages`,
      )
    }

    let lang = args[0]
    let text = args.slice(1).join(' ')
    if (lang.length !== 2) {
      lang = 'es'
      text = args.join(' ')
    }
    if (!text && ctx.quoted?.text) text = ctx.quoted.text
    if (!text) return ctx.reply('Send the text to translate.')

    try {
      const data = await http(
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(text)}`,
      )
      const translated = data[0].map((part) => part[0]).join('')
      await ctx.reply(`🌐 ${translated}`)
    } catch (err) {
      await ctx.reply(`Translation failed: ${err?.message ?? err}`)
    }
  },
}

import { http } from '../../lib/util.js'

const enc = encodeURIComponent

export default {
  name: 'web', category: 'tools', cooldown: 5,
  commands: ['tr', 'weather', 'wiki', 'define', 'short', 'github'],
  description: 'Lookups: tr <lang> <text>, weather <city>, wiki <topic>, define <word>, short <url>, github <user>',
  usage: 'tr es hello | weather London | wiki Alan Turing | define serendipity | short https://... | github torvalds',
  async run(ctx) {
    const q = ctx.query
    const need = (v) => v || ctx.reply(`Usage: ${ctx.config.prefix}${this.usage}`)
    switch (ctx.command) {
      case 'tr': {
        const [lang, ...rest] = ctx.args
        const text = rest.join(' ') || ctx.quoted?.text
        if (!lang || !text) return need(null)
        const d = await http(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${enc(lang)}&dt=t&q=${enc(text)}`)
        return ctx.reply(d[0].map((x) => x[0]).join(''))
      }
      case 'weather': {
        if (!q) return need(null)
        const d = await http(`https://wttr.in/${enc(q)}?format=j1`)
        const c = d.current_condition[0], area = d.nearest_area?.[0]
        return ctx.reply([
          `*${area?.areaName?.[0]?.value ?? q}${area?.country?.[0]?.value ? `, ${area.country[0].value}` : ''}*`,
          `${c.weatherDesc[0].value}, ${c.temp_C}°C (feels like ${c.FeelsLikeC}°C)`,
          `Humidity ${c.humidity}%  Wind ${c.windspeedKmph} km/h`,
        ].join('\n'))
      }
      case 'wiki': {
        if (!q) return need(null)
        const s = await http(`https://en.wikipedia.org/w/rest.php/v1/search/title?q=${enc(q)}&limit=1`)
        const key = s.pages?.[0]?.key
        if (!key) return ctx.reply('Nothing found.')
        const d = await http(`https://en.wikipedia.org/api/rest_v1/page/summary/${enc(key)}`)
        return ctx.reply(`*${d.title}*\n${d.extract}\n\n${d.content_urls?.desktop?.page ?? ''}`)
      }
      case 'define': {
        if (!q) return need(null)
        const d = await http(`https://api.dictionaryapi.dev/api/v2/entries/en/${enc(q.split(' ')[0])}`).catch(() => null)
        if (!Array.isArray(d)) return ctx.reply('No definition found.')
        const lines = d[0].meanings.slice(0, 3).map((m) => `_${m.partOfSpeech}_: ${m.definitions[0].definition}`)
        return ctx.reply(`*${d[0].word}*\n${lines.join('\n')}`)
      }
      case 'short': {
        if (!/^https?:\/\//i.test(q)) return need(null)
        return ctx.reply(await http(`https://is.gd/create.php?format=simple&url=${enc(q)}`, { json: false }))
      }
      case 'github': {
        if (!q) return need(null)
        const u = await http(`https://api.github.com/users/${enc(q.split(' ')[0])}`)
        return ctx.reply([
          `*${u.name ?? u.login}* (@${u.login})`, u.bio, `Repos: ${u.public_repos}  Followers: ${u.followers}`,
          u.location && `Location: ${u.location}`, u.html_url,
        ].filter(Boolean).join('\n'))
      }
    }
  },
}

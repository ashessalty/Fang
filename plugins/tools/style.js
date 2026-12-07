import { http } from '../../lib/util.js'

const decode = (s = '') =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")

// The page is a simple table: <tr><td><span class="aname">Name</span></td><td>content</td></tr>
function parseStyles(html) {
  const rows = html.matchAll(/<tr><td><span class="aname">([^<]+)<\/span><\/td><td>([\s\S]*?)<\/td><\/tr>/g)
  const styles = {}
  for (const [, rawName, rawContent] of rows) {
    const name = decode(rawName)
    const content = decode(rawContent).replace(/^\n/, '').replace(/\n$/, '')
    styles[name + (styles[name] ? ' Reversed' : '')] = content
  }
  return styles
}

export default {
  name: 'style', commands: ['style', 'styletext'], category: 'tools', cooldown: 3,
  description: 'Convert text into many Unicode styles', usage: 'style <text>',
  async run(ctx) {
    const text = ctx.query || ctx.quoted?.text || ''
    if (!text) return ctx.reply(`Usage: ${ctx.config.prefix}style <text>`)

    try {
      const html = await http('http://qaz.wtf/u/convert.cgi?text=' + encodeURIComponent(text), { json: false })
      const entries = Object.entries(parseStyles(html))
      if (!entries.length) return ctx.reply('No styles returned.')
      await ctx.reply(entries.map(([name, value]) => `*${name}*\n${value}`).join('\n\n'))
    } catch (err) {
      await ctx.reply(`Style conversion failed: ${err?.message ?? err}`)
    }
  },
}

import { parseOnOff } from '../../lib/util.js'
import { findEndpoint, call } from '../../lib/drextrash.js'

// Adult (18+) commands. In groups they stay off until an admin runs
// `.nsfw on`; private chats are allowed.
const SEARCH = {
  xnxxsearch: '/nsfw/sxnxx',
  xnxxs: '/nsfw/sxnxx',
  xvideosearch: '/nsfw/sxvideos',
  xvs: '/nsfw/sxvideos',
}
const INFO = {
  xnxxdl: '/nsfw/xnxx',
  xvideosdl: '/nsfw/xvideos',
}

const listOf = (data) => (Array.isArray(data) ? data : data?.result ?? data?.results ?? [])

export default {
  name: 'nsfw',
  commands: ['nsfw', ...Object.keys(SEARCH), ...Object.keys(INFO)],
  category: 'nsfw',
  description: 'Adult content (18+). In groups it must be enabled with .nsfw on by an admin.',
  usage: 'nsfw on|off | xnxxsearch <query> | xnxxdl <url> | xvideosearch <query> | xvideosdl <url>',
  async run(ctx) {
    if (ctx.command === 'nsfw') {
      if (ctx.isGroup && !ctx.isOwner && !(await ctx.isAdmin())) return ctx.reply('Group admins only.')
      const value = parseOnOff(ctx.args[0])
      if (value === null) return ctx.reply(`Usage: ${ctx.config.prefix}nsfw on|off`)
      ctx.app.db.set(ctx.jid, 'nsfw', value)
      return ctx.reply(`NSFW commands are now ${value ? 'on' : 'off'} in this chat.`)
    }

    if (ctx.isGroup && !ctx.app.db.get(ctx.jid, 'nsfw')) {
      return ctx.reply(`Adult commands are disabled here. An admin can enable them with ${ctx.config.prefix}nsfw on.`)
    }

    const query = ctx.query || ctx.quoted?.text
    try {
      if (SEARCH[ctx.command]) {
        if (!query) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} <query>`)
        const res = await call(findEndpoint(SEARCH[ctx.command]), { q: query })
        const list = listOf(res.data?.result)
        if (!list.length) return ctx.reply('No results.')
        const text = list.slice(0, 10)
          .map((v, i) => `${i + 1}. ${v.title}${v.duration ? ` (${v.duration})` : ''}\n${v.url ?? v.link}`)
          .join('\n\n')
        return ctx.reply(text.slice(0, 12_000))
      }

      if (INFO[ctx.command]) {
        const url = ctx.args[0] || query
        if (!url || !/^https?:\/\//i.test(url)) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} <url>`)
        const res = await call(findEndpoint(INFO[ctx.command]), { url })
        const d = res.data?.result ?? res.data ?? {}
        const lines = [d.title, d.duration && `Duration: ${d.duration}`, d.quality && `Quality: ${d.quality}`, d.size && `Size: ${d.size}`]
        if (d.url_dl) {
          for (const [k, v] of Object.entries(d.url_dl)) lines.push(`${k}: ${typeof v === 'object' ? v.url ?? JSON.stringify(v) : v}`)
        }
        return ctx.reply(lines.filter(Boolean).join('\n').slice(0, 12_000) || 'No info found.')
      }
    } catch (err) {
      await ctx.reply(`Request failed: ${err?.message ?? err}`)
    }
  },
}

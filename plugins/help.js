import { formatDuration } from '../lib/util.js'

// Legacy-style menu: decorated header, user stats, then one box per category,
// collapsed behind WhatsApp's invisible "read more" marker.
const READ_MORE = String.fromCharCode(8206).repeat(4001)
const BOX = { top: '┏━━━━━━━━━━━━━━━━┓', mid: '┃≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡┃', bottom: '┗━━━━━━━━━━━━━━━━┛' }
const box = (title, lines) => [BOX.top, `┃ ${title}`, BOX.mid, ...lines, BOX.bottom].join('\n')
const levelOf = (xp) => Math.floor(Math.sqrt((xp || 0) / 100)) + 1

export default {
  name: 'help', commands: ['help', 'menu', 'h'], category: 'general',
  description: 'List commands or show details for one', usage: 'help [command]',
  async run(ctx) {
    const { prefix, name, owners = [], author, repo } = ctx.config

    if (ctx.query) {
      const cmd = ctx.query.toLowerCase()
      const p = ctx.plugins.commands.get(cmd.startsWith(prefix) ? cmd.slice(prefix.length) : cmd)
      if (!p) return ctx.reply('Unknown command.')
      return ctx.reply([
        `*${prefix}${p.commands[0]}* - ${p.description ?? ''}`,
        p.usage && `Usage: ${prefix}${p.usage}`,
        p.commands.length > 1 && `Aliases: ${p.commands.slice(1).join(', ')}`,
        p.ownerOnly && 'Owner only', p.admin && 'Group admins only', p.botAdmin && 'Bot must be admin',
      ].filter(Boolean).join('\n'))
    }

    const { db } = ctx.app
    const user = ctx.user()
    const owner = owners[0] ?? ''
    const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })

    const header = [
      '╭═══〘 ✯✯✯✯✯✯✯✯✯ 〙══╮',
      `║ ◉— *${name}* —◉`,
      '║≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡║',
      `║➤ *Hello,* @${ctx.sender}`,
      '║≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡≡║',
      author && `║➤ *Owner:* ${author}`,
      owner && `║➤ *Number:* wa.me/${owner}`,
      repo && `║➤ *Repo:* ${repo}`,
      `║➤ *Date:* ${date}`,
      `║➤ *Uptime:* ${formatDuration((Date.now() - ctx.app.startedAt) / 1000)}`,
      `║➤ *Bot:* ${ctx.botId === 'main' ? 'Main bot' : `Sub-bot (${ctx.botId})`}`,
      `║➤ *Users:* ${Object.keys(db.data.users).length}`,
      `║➤ *Plugins:* ${ctx.plugins.plugins.size} (${ctx.plugins.commands.size} commands)`,
      '╰═══╡✯✯✯✯✯✯✯✯✯╞═══╯',
    ].filter(Boolean).join('\n')

    const stats = box('*< USER INFO />*', [
      `┣ ✯ *Level:* ${levelOf(user.xp)}`,
      `┣ ✯ *Experience:* ${user.xp ?? 0}`,
      `┣ ✯ *Rank:* ${user.role || 'Novato'}`,
      `┣ ✯ *Coins:* ${user.coins ?? 0}`,
      `┣ ✯ *Bank:* ${user.bank ?? 0}`,
      `┣ ✯ *Warnings:* ${user.warns ?? 0}`,
      `┣ ✯ *Premium:* ${user.premium ? '✅' : '❌'}`,
    ])

    const groups = {}
    for (const p of ctx.plugins.plugins.values()) {
      if (!p.run) continue
      if (!ctx.isOwner && (p.ownerOnly || p.category === 'nsfw')) continue // don't advertise what they can't use
      ;(groups[p.category ?? 'misc'] ??= []).push(...p.commands)
    }
    const sections = Object.entries(groups)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([cat, list]) => box(`<${cat.toUpperCase()}>`, [...new Set(list)].sort().map((c) => `┣ ඬ⃟  □ ${prefix}${c}`)))

    await ctx.reply([header, stats, READ_MORE, ...sections].join('\n\n'), { mentions: [ctx.senderJid] })
  },
}

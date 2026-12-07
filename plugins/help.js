export default {
  name: 'help', commands: ['help', 'menu', 'h'], category: 'general',
  description: 'List commands or show details for one', usage: 'help [command]',
  async run(ctx) {
    const { prefix, name } = ctx.config
    if (ctx.query) {
      const p = ctx.plugins.commands.get(ctx.query.toLowerCase().replace(prefix, ''))
      if (!p) return ctx.reply('Unknown command.')
      return ctx.reply([
        `*${prefix}${p.commands[0]}* - ${p.description ?? ''}`,
        p.usage && `Usage: ${prefix}${p.usage}`,
        p.commands.length > 1 && `Aliases: ${p.commands.slice(1).join(', ')}`,
        p.ownerOnly && 'Owner only', p.admin && 'Group admins only', p.botAdmin && 'Bot must be admin',
      ].filter(Boolean).join('\n'))
    }
    const groups = {}
    let total = 0
    for (const p of ctx.plugins.plugins.values()) {
      if (!p.run) continue
      total += p.commands.length
      ;(groups[p.category ?? 'misc'] ??= []).push(...p.commands)
    }
    const out = [`*${name}* - ${total} commands\n`]
    for (const [cat, list] of Object.entries(groups).sort())
      out.push(`*${cat.toUpperCase()}*\n${list.map((c) => prefix + c).join('  ')}\n`)
    out.push(`Send ${prefix}help <command> for details.`)
    await ctx.reply(out.join('\n'))
  },
}

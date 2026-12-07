const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const digits = (jid) => String(jid || '').split('@')[0].split(':')[0]

export default {
  name: 'kicknum', commands: ['listanum', 'listnum', 'kicknum'],
  category: 'group', groupOnly: true, admin: true, botAdmin: true,
  description: 'List or remove members whose number starts with a prefix',
  usage: 'listnum 234 | kicknum 234 [confirm]',
  async run(ctx) {
    const prefix = (ctx.args[0] || '').replace(/[^0-9]/g, '')
    if (!prefix) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} <number prefix>`)

    const g = await ctx.group()
    const participants = g?.participants ?? []
    const botIds = [ctx.sock.user?.id, ctx.sock.user?.lid].filter(Boolean).map(digits)
    const ownerIds = new Set((ctx.config.owners ?? []).map(digits))
    const superAdmin = participants.find((p) => p.admin === 'superadmin')?.id

    const protectedIds = (p) => {
      const ids = [p.id, p.phoneNumber, p.lid].filter(Boolean).map(digits)
      return ids.some((id) => botIds.includes(id) || ownerIds.has(id) || (superAdmin && digits(superAdmin) === id))
    }
    const matches = participants.filter((p) => {
      const ids = [p.phoneNumber, p.id, p.lid].filter(Boolean).map(String)
      return ids.some((id) => digits(id).startsWith(prefix)) && !protectedIds(p)
    })

    if (!matches.length) return ctx.reply(`No members with a number starting with +${prefix}.`)

    if (ctx.command !== 'kicknum') {
      return ctx.send({
        text: `Members starting with +${prefix} (${matches.length}):\n\n` + matches.map((p) => `⭔ @${digits(p.phoneNumber ?? p.id)}`).join('\n'),
        mentions: matches.map((p) => p.phoneNumber ?? p.id),
      })
    }

    if (matches.length > 3 && (ctx.args[1] || '').toLowerCase() !== 'confirm') {
      return ctx.reply(`That would remove ${matches.length} members. Send ${ctx.config.prefix}kicknum ${prefix} confirm to proceed.`)
    }

    await ctx.reply(`Removing ${matches.length} member(s) starting with +${prefix}...`)
    let removed = 0
    for (const p of matches) {
      const jid = p.phoneNumber ?? p.id
      try {
        await ctx.sock.groupParticipantsUpdate(ctx.jid, [jid], 'remove')
        removed++
      } catch (err) {
        await ctx.reply(`Could not remove @${digits(jid)}: ${err?.message ?? err}`)
      }
      await delay(2000)
    }
    ctx.app.groupCache.delete(ctx.jid)
    await ctx.reply(`Done: ${removed}/${matches.length} removed.`)
  },
}

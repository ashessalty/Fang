export default {
  name: 'admins', commands: ['admins', 'staff'], category: 'group', groupOnly: true,
  description: 'List the group admins', usage: 'admins [message]',
  async run(ctx) {
    const g = await ctx.group()
    if (!g) return ctx.reply('This only works in a group.')

    const admins = (g.participants || []).filter((p) => p.admin)
    const owner = g.owner || admins.find((p) => p.admin === 'superadmin')?.id || `${String(ctx.jid).split('-')[0]}@s.whatsapp.net`
    const ids = [...new Set([...admins.map((p) => p.id), owner].filter(Boolean))]
    const text = [
      '👑 *Group admins*',
      ctx.query && `📢 ${ctx.query}`,
      admins.map((p, i) => `${i + 1}. @${String(p.id).split('@')[0]}`).join('\n') || 'No admins.',
      `Total: ${admins.length}`,
    ].filter(Boolean).join('\n\n')

    let pp = null
    try {
      pp = await ctx.sock.profilePictureUrl(ctx.jid, 'image')
    } catch {}
    if (pp) {
      try {
        await ctx.send({ image: { url: pp }, caption: text, mentions: ids })
        return
      } catch {
        // Fall back to text if the picture can't be sent.
      }
    }
    await ctx.send({ text, mentions: ids })
  },
}

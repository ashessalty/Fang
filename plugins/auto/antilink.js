const LINK = /chat\.whatsapp\.com\/[A-Za-z0-9]{10,}/i

export default {
  name: 'antilink', commands: ['antilink'], category: 'auto', groupOnly: true, admin: true,
  description: 'Block group invite links from non-admins', usage: 'antilink off|delete|kick',
  async onMessage(ctx) {
    if (!ctx.isGroup || ctx.m.key.fromMe) return
    const mode = ctx.app.db.get(ctx.jid, 'antilink', 'off')
    if (mode === 'off' || !LINK.test(ctx.text)) return
    if (ctx.isOwner || (await ctx.isAdmin()) || !(await ctx.isBotAdmin())) return
    await ctx.sock.sendMessage(ctx.jid, { delete: ctx.m.key })
    if (mode === 'kick') await ctx.sock.groupParticipantsUpdate(ctx.jid, [ctx.senderJid], 'remove')
    await ctx.send({ text: `@${ctx.sender} group links are not allowed here.`, mentions: [ctx.senderJid] })
  },
  async run(ctx) {
    const mode = ctx.args[0]
    if (!['off', 'delete', 'kick'].includes(mode)) return ctx.reply(`Usage: ${ctx.config.prefix}antilink off|delete|kick`)
    ctx.app.db.set(ctx.jid, 'antilink', mode)
    await ctx.reply(`antilink: ${mode}`)
  },
}

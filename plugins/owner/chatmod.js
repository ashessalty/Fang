export default {
  name: 'chatmod', category: 'owner', ownerOnly: true,
  commands: ['archive', 'unarchive', 'pinchat', 'unpinchat', 'mutechat', 'unmutechat', 'star', 'unstar'],
  description: 'Manage this chat: archive, pin, mute <hours>, star (reply to a message)',
  async run(ctx) {
    const lastMessages = [{ key: ctx.m.key, messageTimestamp: ctx.m.messageTimestamp }]
    const q = ctx.quoted
    const mods = {
      archive: { archive: true, lastMessages }, unarchive: { archive: false, lastMessages },
      pinchat: { pin: true }, unpinchat: { pin: false },
      mutechat: { mute: (Number(ctx.args[0]) || 8) * 3600 * 1000 }, unmutechat: { mute: null },
    }
    let mod = mods[ctx.command]
    if (!mod) {
      if (!q) return ctx.reply('Reply to the message you want to star/unstar.')
      mod = { star: { messages: [{ id: q.key.id, fromMe: q.key.fromMe }], star: ctx.command === 'star' } }
    }
    await ctx.sock.chatModify(mod, ctx.jid)
    await ctx.react('✅')
  },
}

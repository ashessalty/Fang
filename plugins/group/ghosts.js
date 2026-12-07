export default {
  name: 'ghosts', commands: ['fantasmas', 'verfantasmas', 'sider', 'ghosts'], category: 'group', groupOnly: true, admin: true,
  description: 'List members who never interacted with the bot',
  usage: 'fantasmas [count]',
  async run(ctx) {
    const g = await ctx.group()
    const participants = g?.participants ?? []
    const limit = Math.min(parseInt(ctx.args[0]) || participants.length, participants.length)
    const users = ctx.app.db.data.users ?? {}
    const ghosts = []

    for (const p of participants.slice(0, limit)) {
      if (p.admin) continue
      const id = p.id
      if (!id) continue
      if (!users[id] && !users[String(id).split('@')[0]]) ghosts.push(id)
    }

    if (!ghosts.length) return ctx.reply('No ghost members found - everyone has interacted.')
    await ctx.send({
      text: `👻 *Ghost members* in ${g?.subject ?? ctx.jid}\nChecked: ${limit}\n\n${ghosts.map((v) => `👉 @${String(v).split('@')[0]}`).join('\n')}\n\nThey have never used the bot.`,
      mentions: ghosts,
    })
  },
}

import { num } from '../../lib/util.js'

export default {
  name: 'pair', commands: ['formarpareja', 'formarparejas', 'pair'], category: 'games', groupOnly: true,
  description: 'Pair two random group members', usage: 'pair',
  async run(ctx) {
    const g = await ctx.group()
    const ids = (g?.participants ?? []).map((p) => p.id).filter(Boolean)
    if (ids.length < 2) return ctx.reply('Not enough members in this group.')

    const a = ids[Math.floor(Math.random() * ids.length)]
    let b
    do b = ids[Math.floor(Math.random() * ids.length)]
    while (b === a)

    await ctx.send({
      text: `💘 *@${num(a)}* + *@${num(b)}*\n\nPerfect match!`,
      mentions: [a, b],
    })
  },
}

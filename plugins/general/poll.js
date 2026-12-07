import { getAggregateVotesInPollMessage } from 'baileys'

export default {
  name: 'poll', commands: ['poll', 'votes', 'encuesta'], category: 'general',
  description: 'Create a poll, or read votes by replying to one',
  usage: 'poll Question | option 1 | option 2 ...',
  events: {
    // Baileys delivers encrypted votes; decrypt with the stored creation message
    'messages.update': async ({ data, app }) => {
      for (const { key, update } of data) {
        if (!update?.pollUpdates) continue
        const creation = app.store.get(key)?.message
        if (!creation) continue
        // refresh + cap so the poll cache cannot grow forever
        app.polls.delete(key.id)
        app.polls.set(key.id, getAggregateVotesInPollMessage({ message: creation, pollUpdates: update.pollUpdates }))
        if (app.polls.size > 1000) app.polls.delete(app.polls.keys().next().value)
      }
    },
  },
  async run(ctx) {
    if (ctx.command === 'votes') {
      const v = ctx.quoted && ctx.app.polls.get(ctx.quoted.key.id)
      if (!v) return ctx.reply('Reply to a poll that has received votes.')
      return ctx.reply(v.map((o) => `${o.name}: ${o.voters.length}`).join('\n'))
    }
    const [name, ...values] = ctx.query.split('|').map((s) => s.trim()).filter(Boolean)
    if (!name || values.length < 2) return ctx.reply(`Usage: ${ctx.config.prefix}${this.usage}`)
    await ctx.send({ poll: { name, values, selectableCount: 1 } })
  },
}

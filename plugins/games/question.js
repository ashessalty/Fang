const ANSWERS = [
  'Yes.', 'No.', 'Maybe.', 'Definitely.', 'Ask again later.', 'I would not count on it.',
  'Absolutely!', 'Very unlikely.', 'The signs point to yes.', 'My sources say no.',
  'Only if you are brave.', 'It is written.',
]

export default {
  name: 'question', commands: ['pregunta', 'preguntas', 'apakah', 'question'], category: 'games',
  description: 'Answer a yes/no question', usage: 'pregunta <question>',
  async run(ctx) {
    const q = ctx.query || ctx.quoted?.text
    if (!q) return ctx.reply(`Usage: ${ctx.config.prefix}pregunta <question>`)
    const answer = ANSWERS[Math.floor(Math.random() * ANSWERS.length)]
    await ctx.reply(`❓ ${q}\n\n🎱 ${answer}`)
  },
}

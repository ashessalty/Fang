import { findEndpoint, call } from '../../lib/drextrash.js'

const ADVICE = [
  'Drink water before you reach for another coffee.',
  'If it takes less than two minutes, do it now.',
  'Sleep is a feature, not a luxury.',
  'Back up the things you would cry about losing.',
  'Reply when you can, not when you panic.',
  'A walk outside fixes more than you expect.',
  'Say no early; it is kinder than saying yes and quitting.',
  'Write it down - your future self has a terrible memory.',
  'Ask the question you are afraid of; the answer is rarely as bad as the worry.',
  'Small progress every day beats a perfect plan.',
  'Keep a spare charger and a spare key.',
  'Learn to cook three meals well.',
  'Delete the app that makes you feel worse.',
  'When in doubt, be kind - it is rarely the wrong move.',
]

const ROMANTIC = [
  'You are my favorite notification.',
  'In a world of copies, you are the original.',
  'I would choose you. In a hundred lifetimes, in any version of reality, I would find you and I would choose you.',
  'You are the answer to a question I did not know I was asking.',
  'My favorite place is next to you.',
  'You make ordinary days feel like a plot twist.',
  'If I had a flower for every time I thought of you, I could walk in my garden forever.',
  'Loving you is my favorite habit.',
  'I did not know what I was looking for until I found you.',
  'You are my calm in a very loud world.',
  'Home is not a place; it is wherever you are.',
  'I still get butterflies. Every single time.',
  'Whatever our souls are made of, yours and mine are the same.',
  'You are the reason my phone is always at 2%.',
]

const pick = (list) => list[Math.floor(Math.random() * list.length)]
const box = (title, text) => `╭─◆────◈⚘◈─────◆─╮\n\n⠀⠀${title}\n\n❥ ${text}\n\n╰─◆────◈⚘◈─────◆─╯`

export default {
  name: 'frases', category: 'fun',
  commands: ['advice', 'consejo', 'romantic', 'fraseromantica', 'romancestory', 'historiaromantica'],
  description: 'Random advice, a romantic quote, or a short romantic story written by the AI',
  usage: 'advice | romantic | romancestory',
  async run(ctx) {
    const command = ctx.command
    if (['advice', 'consejo'].includes(command)) return ctx.reply(box('🌟 Advice 🌟', pick(ADVICE)))
    if (['romantic', 'fraseromantica'].includes(command)) return ctx.reply(box('💖 Romantic quote 💖', pick(ROMANTIC)))

    // romancestory / historiaromantica
    try {
      const res = await call(findEndpoint('/ai/gpt'), {
        prompt: 'Write a short romantic story with a title. Maximum 150 words. Plain text.',
        system: 'You are Fang, a warm storyteller.',
      })
      const text = res.data?.result?.response ?? res.data?.response
      if (!text) throw new Error('the AI returned an empty answer')
      await ctx.reply(text)
    } catch (err) {
      await ctx.reply(`Could not write a story right now: ${err?.message ?? err}`)
    }
  },
}

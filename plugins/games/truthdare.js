const TRUTH = [
  'What is the most embarrassing thing you have searched online?',
  'Who was your first crush?',
  'What is the biggest lie you have told a friend?',
  'What is one thing you would never give up?',
  'What is your most useless talent?',
  'What is the last thing you cried about?',
  'Have you ever pretended to be busy to avoid someone?',
  'What is the weirdest food you have eaten?',
  'What is a secret you have kept from your family?',
  'What is the most childish thing you still do?',
]

const DARE = [
  'Send the last photo in your gallery.',
  'Text a friend "I miss you" and screenshot the reply.',
  'Speak only in questions for the next 5 minutes.',
  'Change your status to something embarrassing for an hour.',
  'Sing the chorus of the last song you listened to.',
  'Do 20 push-ups.',
  'Send a random emoji to the 5th chat in your list.',
  'Tell a joke - if nobody laughs, tell another.',
  'Write a poem about the person above you.',
  'Use only emojis for your next 3 messages.',
]

const pick = (list) => list[Math.floor(Math.random() * list.length)]

export default {
  name: 'truthdare', commands: ['verdad', 'truth', 'reto', 'dare'], category: 'games',
  description: 'Truth or dare prompts', usage: 'verdad | reto',
  async run(ctx) {
    const truth = ['verdad', 'truth'].includes(ctx.command)
    await ctx.reply(`${truth ? '🟢 *Truth*' : '🔴 *Dare*'}\n\n${pick(truth ? TRUTH : DARE)}`)
  },
}

const RIDDLES = [
  { q: 'What has keys but cannot open locks?', a: 'a piano' },
  { q: 'What has hands but cannot clap?', a: 'a clock' },
  { q: 'The more you take, the more you leave behind. What am I?', a: 'footsteps' },
  { q: 'What gets wetter the more it dries?', a: 'a towel' },
  { q: 'I speak without a mouth and hear without ears. What am I?', a: 'an echo' },
  { q: 'What has a head and a tail but no body?', a: 'a coin' },
  { q: 'What can travel around the world while staying in a corner?', a: 'a stamp' },
  { q: 'What has many teeth but cannot bite?', a: 'a comb' },
  { q: 'What comes down but never goes up?', a: 'rain' },
  { q: 'I am tall when young and short when old. What am I?', a: 'a candle' },
  { q: 'What breaks the moment you say its name?', a: 'silence' },
  { q: 'What belongs to you but others use it more than you do?', a: 'your name' },
]

const games = new Map() // chat -> { riddle, timer }
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()

// 1 - levenshtein/maxlen, enough to accept typos without a dependency
function similarity(a, b) {
  if (a === b) return 1
  const rows = a.length + 1, cols = b.length + 1
  let prev = Array.from({ length: cols }, (_, i) => i)
  for (let i = 1; i < rows; i++) {
    const cur = [i]
    for (let j = 1; j < cols; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return 1 - prev[cols - 1] / Math.max(a.length, b.length)
}

export default {
  name: 'riddle', commands: ['acertijo', 'acert', 'adivinanza', 'tekateki', 'riddle'], category: 'games',
  description: 'Solve a riddle to win XP', usage: 'riddle',
  async run(ctx) {
    if (games.has(ctx.jid)) return ctx.reply('There is already a riddle running here. Answer it first!')
    const riddle = RIDDLES[Math.floor(Math.random() * RIDDLES.length)]
    const game = { riddle, timer: setTimeout(() => games.delete(ctx.jid), 60_000) }
    games.set(ctx.jid, game)
    await ctx.reply(`🧩 *Riddle*\n\n${riddle.q}\n\nYou have 60s. Reply with your answer!`)
  },
  async onMessage(ctx) {
    const game = games.get(ctx.jid)
    if (!game || ctx.command) return
    const answer = norm(ctx.text)
    if (!answer) return

    const expected = norm(game.riddle.a)
    const score = similarity(answer, expected)
    if (answer === expected || score >= 0.72) {
      clearTimeout(game.timer)
      games.delete(ctx.jid)
      const user = ctx.user()
      user.xp += 50
      ctx.app.db.save()
      await ctx.reply(`✅ Correct! The answer was *${game.riddle.a}*. +50 XP`)
    } else if (score >= 0.5) {
      await ctx.reply('🔥 Close! Try again.')
    }
  },
}

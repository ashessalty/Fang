import { http, pick, rand } from '../../lib/util.js'

const rounds = new Map() // chat -> { answer, reward, expires, kind }
const SYMBOLS = ['🍒', '🍋', '🔔', '💎', '7️⃣']

function bet(ctx, arg) {
  const u = ctx.user()
  const n = arg === 'all' ? u.coins : Math.floor(Number(arg))
  if (!(n >= 1)) return { error: `Usage: ${ctx.config.prefix}${ctx.command} <bet>` }
  if (n > 10_000) return { error: 'Max bet is 10,000.' }
  if (n > u.coins) return { error: `You only have ${u.coins} coins.` }
  return { u, n }
}

export default {
  name: 'quick', category: 'games', cooldown: 3,
  commands: ['math', 'trivia', 'slots', 'flip', 'rps', 'dice'],
  description: 'math [hard], trivia, slots <bet>, flip heads|tails <bet>, rps rock|paper|scissors, dice',
  usage: 'slots 100 | flip heads 50 | rps rock | trivia | math',

  // answers to math/trivia rounds
  async onMessage(ctx) {
    const r = rounds.get(ctx.jid)
    if (!r || ctx.command || ctx.m.key.fromMe) return
    if (Date.now() > r.expires) return rounds.delete(ctx.jid)
    if (ctx.text.trim().toLowerCase() !== r.answer) return
    rounds.delete(ctx.jid)
    ctx.user().coins += r.reward; ctx.app.db.save()
    await ctx.reply({ text: `✅ @${ctx.sender} got it! +${r.reward} coins`, mentions: [ctx.senderJid] })
  },

  async run(ctx) {
    switch (ctx.command) {
      case 'math': {
        const hard = ctx.args[0] === 'hard'
        const a = rand(2, hard ? 99 : 20), b = rand(2, hard ? 30 : 12), op = pick(hard ? ['+', '-', '*'] : ['+', '-'])
        const answer = String(op === '+' ? a + b : op === '-' ? a - b : a * b)
        rounds.set(ctx.jid, { answer, reward: hard ? 80 : 40, expires: Date.now() + 30_000 })
        return ctx.send(`🧮 What is *${a} ${op} ${b}*? (30s, first correct answer wins ${hard ? 80 : 40} coins)`)
      }
      case 'trivia': {
        const d = await http('https://opentdb.com/api.php?amount=1&type=multiple&encode=url3986')
        const q = d.results?.[0]
        if (!q) return ctx.reply('No question available right now.')
        const dec = decodeURIComponent
        const options = [...q.incorrect_answers, q.correct_answer].map(dec).sort(() => Math.random() - 0.5)
        const letter = 'abcd'[options.indexOf(dec(q.correct_answer))]
        rounds.set(ctx.jid, { answer: letter, reward: 100, expires: Date.now() + 30_000 })
        return ctx.send(`❓ ${dec(q.question)}\n\n${options.map((o, i) => `${'ABCD'[i]}) ${o}`).join('\n')}\n\nSend A, B, C or D (30s, 100 coins).`)
      }
      case 'slots': {
        const b = bet(ctx, ctx.args[0]); if (b.error) return ctx.reply(b.error)
        const reels = [pick(SYMBOLS), pick(SYMBOLS), pick(SYMBOLS)]
        const uniq = new Set(reels).size
        const mult = uniq === 1 ? 6 : uniq === 2 ? 1 : 0 // returned multiple of the bet
        b.u.coins += b.n * mult - b.n; ctx.app.db.save()
        return ctx.reply(`🎰 ${reels.join(' ')}\n${mult === 6 ? `JACKPOT! +${b.n * 5}` : mult === 1 ? 'Two of a kind, bet returned.' : `You lost ${b.n}.`}\nBalance: ${b.u.coins}`)
      }
      case 'flip': {
        const side = ctx.args[0]?.toLowerCase()
        if (!['heads', 'tails'].includes(side)) return ctx.reply('Usage: flip heads|tails <bet>')
        const b = bet(ctx, ctx.args[1]); if (b.error) return ctx.reply(b.error)
        const result = pick(['heads', 'tails']), won = result === side
        b.u.coins += won ? b.n : -b.n; ctx.app.db.save()
        return ctx.reply(`🪙 ${result}! You ${won ? `won ${b.n}` : `lost ${b.n}`}. Balance: ${b.u.coins}`)
      }
      case 'rps': {
        const mine = ['rock', 'paper', 'scissors'], you = ctx.args[0]?.toLowerCase()
        if (!mine.includes(you)) return ctx.reply('Usage: rps rock|paper|scissors')
        const bot = pick(mine)
        const res = you === bot ? 'Draw!' : (you === 'rock' && bot === 'scissors') || (you === 'paper' && bot === 'rock') || (you === 'scissors' && bot === 'paper') ? 'You win! 🎉' : 'I win! 😎'
        return ctx.reply(`You: ${you}\nMe: ${bot}\n${res}`)
      }
      case 'dice': return ctx.reply(`🎲 ${rand(1, 6)}`)
    }
  },
}

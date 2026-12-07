import { num } from '../../lib/util.js'

const games = new Map() // chat -> game
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
const NUMS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣']
const board = (g) => {
  const c = g.b.map((v, i) => (v === 'X' ? '❌' : v === 'O' ? '⭕' : NUMS[i]))
  return [0, 3, 6].map((r) => c.slice(r, r + 3).join('')).join('\n')
}
const winner = (b) => LINES.map(([x, y, z]) => (b[x] && b[x] === b[y] && b[x] === b[z] ? b[x] : null)).find(Boolean)

export default {
  name: 'tictactoe', commands: ['ttt', 'tttend'], category: 'games',
  description: 'Tic-tac-toe vs a friend: ttt @user, then send a number 1-9 on your turn. tttend stops the game.',
  async onMessage(ctx) {
    const g = games.get(ctx.jid)
    if (!g || !/^[1-9]$/.test(ctx.text.trim())) return
    if (Date.now() - g.at > 10 * 60_000) return games.delete(ctx.jid)
    const cur = g.turn === 'X' ? g.x : g.o
    if (!ctx.senderIds.includes(num(cur))) return
    const cell = Number(ctx.text) - 1
    if (g.b[cell]) return ctx.reply('That square is taken.')
    g.b[cell] = g.turn; g.at = Date.now()
    const w = winner(g.b)
    const mentions = [g.x, g.o]
    if (w || g.b.every(Boolean)) {
      games.delete(ctx.jid)
      if (w) { const u = ctx.user(); u.coins += 30; ctx.app.db.save() }
      return ctx.send({ text: `${board(g)}\n\n${w ? `🏆 @${num(cur)} wins! (+30 coins)` : "It's a draw!"}`, mentions })
    }
    g.turn = g.turn === 'X' ? 'O' : 'X'
    const nxt = g.turn === 'X' ? g.x : g.o
    await ctx.send({ text: `${board(g)}\n\n@${num(nxt)}'s turn (${g.turn === 'X' ? '❌' : '⭕'})`, mentions })
  },
  async run(ctx) {
    if (ctx.command === 'tttend') { games.delete(ctx.jid); return ctx.reply('Game ended.') }
    const opp = ctx.mentioned[0] ?? ctx.quoted?.sender
    if (!opp || ctx.senderIds.includes(num(opp))) return ctx.reply(`Usage: ${ctx.config.prefix}ttt @opponent`)
    if (games.has(ctx.jid)) return ctx.reply(`A game is already running here. ${ctx.config.prefix}tttend to stop it.`)
    const g = { x: ctx.senderJid, o: opp, b: Array(9).fill(null), turn: 'X', at: Date.now() }
    games.set(ctx.jid, g)
    await ctx.send({ text: `${board(g)}\n\n@${num(g.x)} ❌ vs @${num(g.o)} ⭕\n@${num(g.x)} starts. Send a number 1-9.`, mentions: [g.x, g.o] })
  },
}

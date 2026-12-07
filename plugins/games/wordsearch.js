const GRID = 16
const WORDS = [
  'ELEPHANT', 'PINEAPPLE', 'MOUNTAIN', 'GUITAR', 'DIAMOND', 'JOURNEY', 'HARMONY', 'ORCHID',
  'THUNDER', 'WHISPER', 'GALAXY', 'PUMPKIN', 'COMPASS', 'LANTERN', 'MYSTERY', 'PENGUIN',
  'RAINBOW', 'SUNFLOWER', 'VOLCANO', 'WIZARD',
]
const DIRECTIONS = {
  Horizontal: [0, 1],
  Vertical: [1, 0],
  'Diagonal down': [1, 1],
  'Diagonal up': [-1, 1],
}

const games = new Map() // chat -> game

const random = (n) => Math.floor(Math.random() * n)

function createGame() {
  const word = WORDS[random(WORDS.length)]
  const names = Object.keys(DIRECTIONS)
  let row, col, dir
  for (;;) {
    dir = names[random(names.length)]
    const [dr, dc] = DIRECTIONS[dir]
    row = random(GRID)
    col = random(GRID)
    const endRow = row + dr * (word.length - 1)
    const endCol = col + dc * (word.length - 1)
    if (endRow >= 0 && endRow < GRID && endCol >= 0 && endCol < GRID) break
  }

  const grid = Array.from({ length: GRID }, () =>
    Array.from({ length: GRID }, () => String.fromCharCode(65 + random(26))))
  const [dr, dc] = DIRECTIONS[dir]
  for (let i = 0; i < word.length; i++) grid[row + dr * i][col + dc * i] = word[i]

  return { word, row, col, dir, grid, attempts: 3 }
}

function render(game) {
  const header = '    ' + [...Array(GRID).keys()].map((n) => String(n).padStart(2)).join('')
  const rows = game.grid.map((r, i) => `${String(i).padStart(2)}  ${r.join(' ')}`)
  return '```\n' + header + '\n' + rows.join('\n') + '\n```'
}

// Accepts "2 8", "2,8" or the legacy concatenated "28".
function parseAnswer(text) {
  const clean = String(text).trim()
  const spaced = clean.match(/^(\d{1,2})[\s,]+(\d{1,2})$/)
  if (spaced) return [Number(spaced[1]), Number(spaced[2])]
  if (/^\d{2}$/.test(clean)) return [Number(clean[0]), Number(clean[1])]
  return null
}

export default {
  name: 'wordsearch',
  commands: ['buscarpalabra', 'sopa', 'soup', 'wordsearch', 'wordfind', 'spdeletras', 'spletras', 'sppalabras', 'spalabras', 'spdepalabras'],
  category: 'games',
  description: 'Find the hidden word in a 16x16 grid and guess its starting position',
  usage: 'wordsearch (then reply with row column)',
  async run(ctx) {
    if (games.has(ctx.jid)) return ctx.reply('There is already a word search running here. Answer it first!')

    const game = createGame()
    game.timer = setTimeout(() => games.delete(ctx.jid), 5 * 60_000)
    games.set(ctx.jid, game)

    await ctx.reply([
      '🔠 *WORD SEARCH*',
      '',
      `Find the hidden word: *${game.word}*`,
      `You have *${game.attempts}* attempts and 5 minutes.`,
      '',
      'Reply with the starting position as `row column` (e.g. `2 8`).',
    ].join('\n'))
    await ctx.reply(render(game))
  },

  async onMessage(ctx) {
    const game = games.get(ctx.jid)
    if (!game || ctx.command) return
    const answer = parseAnswer(ctx.text)
    if (!answer) return

    const [row, col] = answer
    if (row === game.row && col === game.col) {
      clearTimeout(game.timer)
      games.delete(ctx.jid)

      const diamonds = game.word.length <= 4 ? 4 : game.word.length <= 8 ? 8 : game.word.length <= 11 ? 24 : 32
      const user = ctx.user()
      user.limit = (user.limit || 0) + diamonds
      ctx.app.db.save()

      return ctx.reply(`🎉 Correct! You found *${game.word}* at ${row},${col} (${game.dir}).\n+${diamonds} 💎\nDiamonds: ${user.limit}`)
    }

    game.attempts -= 1
    if (game.attempts <= 0) {
      clearTimeout(game.timer)
      games.delete(ctx.jid)
      await ctx.reply(`❌ No attempts left. The word *${game.word}* started at ${game.row},${game.col} (${game.dir}).`)
      return
    }
    await ctx.reply(`❌ Wrong position. ${game.attempts} attempt(s) left.`)
    await ctx.reply(render(game))
  },
}

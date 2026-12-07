import { num } from '../../lib/util.js'

// Rock-paper-scissors PvP: challenge in a group, accept there, then each
// player sends their choice in private. State is kept here (not on conn).
const rooms = new Map() // id -> room
const WAIT_MS = 60_000
const POINTS_WIN = 500
const POINTS_LOSE = -100

const sameUser = (a, b) => { const n = num(a); return n !== '' && n === num(b) }
const roomOf = (jid) => [...rooms.values()].find((r) => [r.p, r.p2].some((x) => sameUser(x, jid)))

const CHOICES = { rock: 'rock', paper: 'paper', scissors: 'scissors', piedra: 'rock', papel: 'paper', tijera: 'scissors' }
const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' }
const CHOICE_RE = /^(rock|paper|scissors|piedra|papel|tijera)\b/i
const ACCEPT_RE = /^(accept|aceptar|gas|si|yes|ok)$/i
const REJECT_RE = /^(reject|rechazar|no|tolak|gamau)$/i

const emoji = { rock: '🪨', paper: '📄', scissors: '✂️' }

function close(room, reason) {
  clearTimeout(room.timer)
  rooms.delete(room.id)
  if (reason) room.app.log.info(`[rps] ${room.id}: ${reason}`)
}

async function resolve(room) {
  const { app } = room
  const a = room.choices.p1
  const b = room.choices.p2
  const tie = a === b
  const winner = tie ? null : BEATS[a] === b ? room.p : room.p2
  const loser = winner ? (sameUser(winner, room.p) ? room.p2 : room.p) : null

  if (winner) {
    const w = app.db.user(num(winner)), l = app.db.user(num(loser))
    w.exp = (w.exp ?? 0) + POINTS_WIN
    l.exp = Math.max(0, (l.exp ?? 0) + POINTS_LOSE) // never below zero
    app.db.save()
  }
  close(room)

  await room.sock.sendMessage(room.chat, {
    text: [
      '👑 *RPS PvP results*',
      tie ? 'It is a tie!' : '',
      `@${num(room.p)}: ${emoji[a]} ${a}${tie ? '' : winner && sameUser(winner, room.p) ? ` - won +${POINTS_WIN} XP` : ` - lost ${POINTS_LOSE} XP`}`,
      `@${num(room.p2)}: ${emoji[b]} ${b}${tie ? '' : winner && sameUser(winner, room.p2) ? ` - won +${POINTS_WIN} XP` : ` - lost ${POINTS_LOSE} XP`}`,
    ].filter(Boolean).join('\n'),
    mentions: [room.p, room.p2],
  }).catch(() => {})
}

export default {
  name: 'rpspvp', commands: ['pvp', 'suit', 'suitpvp'], category: 'games', groupOnly: true,
  description: 'Rock-paper-scissors against another member', usage: 'suit @user',
  async run(ctx) {
    if (roomOf(ctx.senderJid)) return ctx.reply('You are already in a game.')
    const opponent = ctx.target()
    if (!opponent || sameUser(opponent, ctx.senderJid)) return ctx.reply(`Usage: ${ctx.config.prefix}suit @user`)
    if (roomOf(opponent)) return ctx.reply('That user is already in a game.')

    const id = `suit_${Date.now()}`
    const room = {
      id, chat: ctx.jid, sock: ctx.sock, app: ctx.app,
      p: ctx.senderJid, p2: opponent, status: 'wait', choices: {},
      timer: setTimeout(() => {
        if (rooms.has(id)) {
          rooms.delete(id)
          ctx.sock.sendMessage(ctx.jid, { text: '⌛ The challenge expired.' }).catch(() => {})
        }
      }, WAIT_MS),
    }
    rooms.set(id, room)
    await ctx.send({
      text: `🎮 *RPS PvP*\n\n@${num(room.p)} challenges @${num(room.p2)}!\n\n@${num(room.p2)}, reply *accept* or *reject*.`,
      mentions: [room.p, room.p2],
    })
  },

  async onMessage(ctx) {
    const room = roomOf(ctx.senderJid)
    if (!room) return
    const text = String(ctx.text || '').trim()
    if (!text) return

    // Accept / reject (group chat, opponent only)
    if (room.status === 'wait') {
      if (!sameUser(ctx.senderJid, room.p2) || ctx.jid !== room.chat) return
      if (REJECT_RE.test(text)) {
        close(room)
        return ctx.reply('Match rejected.')
      }
      if (!ACCEPT_RE.test(text)) return

      room.status = 'play'
      clearTimeout(room.timer)
      room.timer = setTimeout(() => {
        if (!rooms.has(room.id)) return
        close(room, 'timed out')
        room.sock.sendMessage(room.chat, { text: '⌛ Nobody finished choosing, game cancelled.' }).catch(() => {})
      }, WAIT_MS)

      await ctx.send({
        text: `✅ Match accepted!\n\n@${num(room.p)} and @${num(room.p2)}: send *rock*, *paper* or *scissors* in private.`,
        mentions: [room.p, room.p2],
      })
      await room.sock.sendMessage(room.p, { text: 'Your turn: rock, paper or scissors?' }).catch(() => {})
      await room.sock.sendMessage(room.p2, { text: 'Your turn: rock, paper or scissors?' }).catch(() => {})
      return
    }

    // Choices (private chat only)
    if (room.status !== 'play' || ctx.isGroup) return
    const isP1 = sameUser(ctx.senderJid, room.p)
    const isP2 = sameUser(ctx.senderJid, room.p2)
    if (!isP1 && !isP2) return
    const word = text.match(CHOICE_RE)?.[0]?.toLowerCase()
    if (!word) return
    const key = isP1 ? 'p1' : 'p2'
    if (room.choices[key]) return ctx.reply('You already chose.')

    room.choices[key] = CHOICES[word]
    await ctx.reply(`You chose ${emoji[room.choices[key]]} ${room.choices[key]}.`)
    if (room.choices.p1 && room.choices.p2) await resolve(room)
  },
}

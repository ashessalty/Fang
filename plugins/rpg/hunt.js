import { formatDuration } from '../../lib/util.js'

const ANIMALS = [
  ['banteng', '🐂'], ['harimau', '🐅'], ['gajah', '🐘'], ['kambing', '🐐'],
  ['panda', '🐼'], ['buaya', '🐊'], ['kerbau', '🐃'], ['sapi', '🐮'],
  ['monyet', '🐒'], ['babihutan', '🐗'], ['babi', '🐖'], ['ayam', '🐓'],
]
const COOLDOWN = 45 * 60_000

export default {
  name: 'hunt', commands: ['hunt', 'berburu', 'cazar', 'caza'], category: 'rpg', groupOnly: true,
  description: 'Hunt animals (45 min cooldown)', usage: 'hunt',
  async run(ctx) {
    const user = ctx.user()
    const wait = (user.lastberburu || 0) + COOLDOWN - Date.now()
    if (wait > 0) return ctx.reply(`You are still resting from the last hunt. Try again in ${formatDuration(wait / 1000)}.`)

    user.lastberburu = Date.now()
    const caught = []
    for (const [key, emoji] of ANIMALS) {
      const n = Math.floor(Math.random() * 5)
      if (!n) continue
      user[key] = (user[key] || 0) + n
      caught.push(`${emoji} ${key} ×${n}`)
    }
    ctx.app.db.save()

    await ctx.reply(`🏹 *Hunt results*\n\n${caught.length ? caught.join('\n') : 'You caught nothing this time.'}`)
  },
}

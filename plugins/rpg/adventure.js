import { rpg } from '../../lib/rpg.js'
import { formatDuration } from '../../lib/util.js'

const COOLDOWN = 25 * 60_000
const PLACES = [
  ['Brazil', 'Brasília'], ['Kenya', 'Nairobi'], ['Mexico', 'Mexico City'], ['Japan', 'Tokyo'],
  ['France', 'Paris'], ['Egypt', 'Cairo'], ['India', 'New Delhi'], ['Canada', 'Ottawa'],
  ['Australia', 'Canberra'], ['Argentina', 'Buenos Aires'], ['Spain', 'Madrid'], ['Italy', 'Rome'],
  ['Germany', 'Berlin'], ['Turkey', 'Ankara'], ['South Africa', 'Pretoria'], ['Chile', 'Santiago'],
  ['Colombia', 'Bogotá'], ['Peru', 'Lima'], ['Portugal', 'Lisbon'], ['Greece', 'Athens'],
]
const LOOT = [
  ['money', 200, 500], ['exp', 100, 400], ['trash', 50, 150], ['potion', 1, 3], ['rock', 1, 2],
  ['joincount', 1, 2], ['wood', 1, 3], ['string', 1, 2], ['common', 0, 2], ['uncoommon', 0, 1],
  ['mythic', 0, 1], ['legendary', 0, 1], ['cat', 0, 1], ['dog', 0, 1], ['horse', 0, 1], ['wolf', 0, 1],
]
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min

export default {
  name: 'adventure', commands: ['adventure', 'adv', 'aventura', 'aventurar'], category: 'rpg',
  description: 'Go on an adventure for loot (25 min cooldown, needs 80+ health)', usage: 'adventure',
  async run(ctx) {
    const user = ctx.user()
    if ((user.health ?? 100) < 80) return ctx.reply('You need at least 80 health to go on an adventure. Use .heal first.')

    const wait = (user.lastadventure || 0) + COOLDOWN - Date.now()
    if (wait > 0) return ctx.reply(`You are resting from the last adventure. Try again in ${formatDuration(wait / 1000)}.`)

    const [country, capital] = PLACES[rand(0, PLACES.length - 1)]
    const lines = [`🌍 *Adventure in ${country}* (${capital})`, '']

    const damage = rand(15, 35)
    user.health = Math.max(0, (user.health ?? 100) - damage)
    lines.push(`❤️ -${damage} health`)
    if ((user.armor ?? 0) > 0) {
      const wear = rand(1, 5)
      user.armordurability = Math.max(0, (user.armordurability ?? 0) - wear)
      lines.push(`🥼 -${wear} armor durability`)
    }

    for (const [item, min, max] of LOOT) {
      const total = rand(min, max)
      if (!total) continue
      user[item] = (user[item] ?? 0) + total
      lines.push(`» ${rpg.emoticon(item)} ${total}`)
    }

    user.lastadventure = Date.now()
    ctx.app.db.save()
    await ctx.reply(lines.join('\n'))
  },
}

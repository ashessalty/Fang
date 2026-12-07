import { http, pick, rand } from '../../lib/util.js'

const BALL = ['It is certain.', 'Without a doubt.', 'Yes, definitely.', 'Most likely.', 'Signs point to yes.', 'Ask again later.', 'Cannot predict now.', "Don't count on it.", 'My sources say no.', 'Very doubtful.']

export default {
  name: 'fun', category: 'fun', cooldown: 3,
  commands: ['8ball', 'joke', 'fact', 'cat', 'dog', 'ship', 'choose', 'roll'],
  description: '8ball <q>, joke, fact, cat, dog, ship @a @b, choose a | b | c, roll 2d6',
  usage: '8ball will it work? | choose pizza | sushi | roll 2d20',
  async run(ctx) {
    switch (ctx.command) {
      case '8ball': return ctx.reply(ctx.query ? `🎱 ${pick(BALL)}` : 'Ask a question first.')
      case 'joke': { const j = await http('https://official-joke-api.appspot.com/random_joke'); return ctx.reply(`${j.setup}\n\n${j.punchline}`) }
      case 'fact': { const f = await http('https://uselessfacts.jsph.pl/api/v2/facts/random?language=en'); return ctx.reply(f.text) }
      case 'cat': { const c = await http('https://api.thecatapi.com/v1/images/search'); return ctx.reply({ image: { url: c[0].url } }) }
      case 'dog': { const d = await http('https://dog.ceo/api/breeds/image/random'); return ctx.reply({ image: { url: d.message } }) }
      case 'ship': {
        const names = ctx.query.split(/\s+/).filter(Boolean)
        if (names.length < 2) return ctx.reply('Usage: ship <name> <name>')
        const seed = [...names.slice(0, 2).map((n) => n.toLowerCase()).sort().join('+')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 101, 7)
        return ctx.reply(`💘 ${names[0]} + ${names[1]} = *${seed}%*`)
      }
      case 'choose': {
        const opts = ctx.query.split('|').map((s) => s.trim()).filter(Boolean)
        return ctx.reply(opts.length > 1 ? `I choose: *${pick(opts)}*` : 'Usage: choose a | b | c')
      }
      case 'roll': {
        const m = (ctx.args[0] ?? '1d6').match(/^(\d{1,2})d(\d{1,4})$/i)
        if (!m) return ctx.reply('Usage: roll 2d6')
        const rolls = Array.from({ length: +m[1] }, () => rand(1, +m[2]))
        return ctx.reply(`🎲 ${rolls.join(' + ')} = *${rolls.reduce((a, b) => a + b, 0)}*`)
      }
    }
  },
}

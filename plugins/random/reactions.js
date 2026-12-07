import { num } from '../../lib/util.js'
import { findEndpoint, call } from '../../lib/drextrash.js'

// Anime reaction images, served by the Trashcore fun endpoints
// (waifu.pics / otakugifs / nekos.life behind them).
const REACTIONS = {
  hug: ['/fun/waifu/hug', 'hugs'],
  pat: ['/fun/waifu/pat', 'pats'],
  kiss: ['/fun/waifu/kiss', 'kisses'],
  slap: ['/fun/waifu/slap', 'slaps'],
  wave: ['/fun/waifu/wave', 'waves at'],
  smile: ['/fun/waifu/smile', 'smiles at'],
  cry: ['/fun/waifu/cry', 'cries with'],
  dance: ['/fun/waifu/dance', 'dances with'],
  poke: ['/fun/waifu/poke', 'pokes'],
  cuddle: ['/fun/waifu/cuddle', 'cuddles'],
  blush: ['/fun/waifu/blush', 'blushes at'],
  smug: ['/fun/waifu/smug', 'smirks at'],
  wink: ['/fun/waifu/wink', 'winks at'],
  bite: ['/fun/waifu/bite', 'bites'],
  nom: ['/fun/waifu/nom', 'noms'],
  yeet: ['/fun/waifu/yeet', 'yeets'],
  glomp: ['/fun/waifu/glomp', 'glomps'],
  happy: ['/fun/waifu/happy', 'is happy with'],
  highfive: ['/fun/waifu/highfive', 'high-fives'],
  neko: ['/fun/nekos/meow', 'sends a neko to'],
}

export default {
  name: 'reactions',
  commands: Object.keys(REACTIONS),
  category: 'fun',
  description: 'Anime reaction images (hug, pat, kiss, slap, neko...)',
  usage: 'hug [@user]',
  async run(ctx) {
    const [endpoint, verb] = REACTIONS[ctx.command]
    const target = ctx.target()
    const caption = target
      ? `@${ctx.sender} ${verb} @${num(target)}`
      : `@${ctx.sender} ${verb} everyone`

    try {
      const res = await call(findEndpoint(endpoint), {})
      const url = res.data?.result?.url
      if (!url) throw new Error('no image returned')
      await ctx.send({
        image: { url },
        caption,
        mentions: [ctx.senderJid, ...(target ? [target] : [])].filter(Boolean),
      })
    } catch (err) {
      await ctx.reply(`Could not get the image: ${err?.message ?? err}`)
    }
  },
}

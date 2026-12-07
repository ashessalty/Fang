import { num } from '../../lib/util.js'

export default {
  name: 'tag', commands: ['tagall', 'hidetag'], category: 'messages', groupOnly: true, admin: true, cooldown: 30,
  description: 'Mention everyone (visible list or hidden)', usage: 'tagall [text] | hidetag [text]',
  async run(ctx) {
    const ids = (await ctx.group()).participants.map((p) => p.id)
    if (ctx.command === 'hidetag') return ctx.send({ text: ctx.query || '\u200e', mentions: ids })
    const list = ids.map((i) => `@${num(i)}`).join(' ')
    await ctx.send({ text: `${ctx.query || 'Attention everyone'}\n\n${list}`, mentions: ids })
  },
}

const more = String.fromCharCode(8206)
const readMore = more.repeat(4001)

export default {
  name: 'readmore', commands: ['spoiler', 'hidetext', 'readmore', 'selengkapnya'], category: 'tools',
  description: 'Hide the rest of the text behind a "read more"',
  usage: 'readmore <visible>|<hidden>',
  async run(ctx) {
    let [left, right] = ctx.query.split('|')
    if (left === undefined) left = ''
    if (right === undefined) right = ''
    await ctx.reply(left + readMore + right)
  },
}

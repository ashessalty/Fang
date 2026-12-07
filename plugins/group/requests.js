import { num } from '../../lib/util.js'

export default {
  name: 'requests', commands: ['requests', 'approve', 'reject'], category: 'group',
  groupOnly: true, admin: true, botAdmin: true,
  description: 'List, approve or reject pending join requests (approve/reject apply to all pending)',
  async run(ctx) {
    const list = (await ctx.sock.groupRequestParticipantsList(ctx.jid)) ?? []
    const jids = list.map((r) => r.jid ?? r.phone_number).filter(Boolean)
    if (!jids.length) return ctx.reply('No pending requests.')
    if (ctx.command === 'requests')
      return ctx.send({ text: jids.map((j) => `@${num(j)}`).join('\n'), mentions: jids })
    await ctx.sock.groupRequestParticipantsUpdate(ctx.jid, jids, ctx.command === 'approve' ? 'approve' : 'reject')
    await ctx.reply(`${ctx.command === 'approve' ? 'Approved' : 'Rejected'} ${jids.length} request(s).`)
  },
}

import { num } from '../../lib/util.js'

export default {
  name: 'ginfo', commands: ['ginfo', 'groupinfo'], category: 'group', groupOnly: true,
  description: 'Show group details',
  async run(ctx) {
    const g = await ctx.group()
    const admins = g.participants.filter((p) => p.admin).length
    await ctx.reply([
      `*${g.subject}*`,
      `ID: ${g.id}`,
      `Members: ${g.participants.length} (${admins} admins)`,
      g.owner && `Owner: +${num(g.owner)}`,
      g.creation && `Created: ${new Date(g.creation * 1000).toISOString().slice(0, 10)}`,
      `Only admins can send: ${g.announce ? 'yes' : 'no'}`,
      `Only admins can edit info: ${g.restrict ? 'yes' : 'no'}`,
      g.ephemeralDuration && `Disappearing: ${g.ephemeralDuration / 86400} days`,
      g.joinApprovalMode && 'Join approval: on',
      g.desc && `\n${g.desc}`,
    ].filter(Boolean).join('\n'))
  },
}

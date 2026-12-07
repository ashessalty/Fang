import { toJid } from '../../lib/util.js'

export default {
  name: 'groupsadmin', commands: ['gcreate', 'join', 'leave', 'groups'], category: 'owner', ownerOnly: true,
  description: 'gcreate Name | num num | join <invite link> | leave | groups',
  async run(ctx) {
    const { sock } = ctx
    switch (ctx.command) {
      case 'gcreate': {
        const [subject, nums = ''] = ctx.query.split('|').map((s) => s.trim())
        if (!subject) return ctx.reply('Usage: gcreate Name | 4470... 4471...')
        const g = await sock.groupCreate(subject, nums.split(/\s+/).filter(Boolean).map(toJid))
        return ctx.reply(`Created *${g.subject}*\n${g.id}`)
      }
      case 'join': {
        const code = ctx.args[0]?.match(/chat\.whatsapp\.com\/([\w-]+)/)?.[1] ?? ctx.args[0]
        if (!code) return ctx.reply('Usage: join <invite link>')
        return ctx.reply(`Joined ${await sock.groupAcceptInvite(code)}`)
      }
      case 'leave':
        if (!ctx.isGroup) return ctx.reply('Use this inside a group.')
        return sock.groupLeave(ctx.jid)
      case 'groups': {
        const all = Object.values(await sock.groupFetchAllParticipating())
        for (const g of all) ctx.app.groupCache.set(g.id, g) // warm the cache
        return ctx.reply(all.map((g) => `${g.subject} (${g.participants.length})`).join('\n') || 'Not in any groups.')
      }
    }
  },
}

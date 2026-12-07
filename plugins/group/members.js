import { num } from '../../lib/util.js'

const actions = { add: 'add', kick: 'remove', remove: 'remove', kick2: 'remove', echar2: 'remove', hechar2: 'remove', sacar2: 'remove', promote: 'promote', demote: 'demote' }

export default {
  name: 'members', commands: Object.keys(actions), category: 'group', groupOnly: true, admin: true, botAdmin: true,
  description: 'Add, remove, promote or demote members', usage: 'add <number> | kick/promote/demote @user',
  async run(ctx) {
    const targets = ctx.mentioned.length ? ctx.mentioned : [ctx.target()].filter(Boolean)
    if (!targets.length) return ctx.reply(`Usage: ${ctx.config.prefix}${ctx.command} @user (or reply / number)`)
    const res = await ctx.sock.groupParticipantsUpdate(ctx.jid, targets, actions[ctx.command])
    ctx.app.groupCache.delete(ctx.jid)
    const lines = targets.map((t, i) => `@${num(t)}: ${res?.[i]?.status === '200' || !res?.[i] ? 'ok' : res[i].status}`)
    await ctx.send({ text: `${ctx.command}\n${lines.join('\n')}`, mentions: targets })
  },
}

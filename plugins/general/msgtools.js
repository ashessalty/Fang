import { toJid } from '../../lib/util.js'

export default {
  name: 'msgtools', commands: ['react', 'del', 'edit', 'fwd'], category: 'messages',
  description: 'React to, delete, edit or forward a message (reply to it)',
  usage: 'react <emoji> | del | edit <text> | fwd <number>',
  async run(ctx) {
    const q = ctx.quoted
    const { sock, jid, command } = ctx
    if (['edit', 'fwd'].includes(command) && !ctx.isOwner) return ctx.reply('Owner only.')

    if (command === 'react')
      return sock.sendMessage(jid, { react: { text: ctx.args[0] ?? '👍', key: q?.key ?? ctx.m.key } })

    if (!q) return ctx.reply('Reply to a message first.')

    if (command === 'del') {
      if (!q.key.fromMe) {
        if (!ctx.isOwner && !(await ctx.isAdmin())) return ctx.reply('Only admins can delete other people’s messages.')
        if (!(await ctx.isBotAdmin())) return ctx.reply('I need to be admin to delete other people’s messages.')
      }
      return sock.sendMessage(jid, { delete: q.key })
    }
    if (command === 'edit') {
      if (!q.key.fromMe || !ctx.query) return ctx.reply('Reply to one of my messages with the new text.')
      return sock.sendMessage(jid, { text: ctx.query, edit: q.key })
    }
    // fwd
    if (!ctx.args[0]) return ctx.reply(`Usage: ${ctx.config.prefix}fwd <number|jid>`)
    const to = ctx.args[0].includes('@') ? ctx.args[0] : toJid(ctx.args[0])
    await sock.sendMessage(to, { forward: { key: q.key, message: q.message } })
    await ctx.react('✅')
  },
}

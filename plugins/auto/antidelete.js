import { proto } from 'baileys'
import { num, isViewOnce, parseOnOff } from '../../lib/util.js'

export default {
  name: 'antidelete', commands: ['antidelete'], category: 'auto',
  description: 'Re-post messages deleted in this chat (view-once is never re-posted)', usage: 'antidelete on|off',
  events: {
    'messages.update': async ({ sock, data, app }) => {
      for (const { key, update } of data) {
        if (update?.messageStubType !== proto.WebMessageInfo.StubType.REVOKE) continue
        if (key.fromMe || !app.db.get(key.remoteJid, 'antidelete')) continue
        const original = app.store.get(key)
        if (!original?.message || isViewOnce(original.message)) continue
        const who = key.participant ?? key.remoteJid
        await sock.sendMessage(key.remoteJid, { text: `🗑️ @${num(who)} deleted a message:`, mentions: [who] })
        await sock.sendMessage(key.remoteJid, { forward: original })
      }
    },
  },
  async run(ctx) {
    if (ctx.isGroup && !ctx.isOwner && !(await ctx.isAdmin())) return ctx.reply('Group admins only.')
    const v = parseOnOff(ctx.args[0])
    if (v === null) return ctx.reply(`Usage: ${ctx.config.prefix}antidelete on|off`)
    ctx.app.db.set(ctx.jid, 'antidelete', v)
    await ctx.reply(`antidelete is now ${v ? 'on' : 'off'}.`)
  },
}

import { ask, clearHistory } from '../../lib/ai.js'
import { parseOnOff } from '../../lib/util.js'

async function answer(ctx, prompt) {
  const src = ctx.type === 'imageMessage' ? { msg: ctx.m, body: ctx.body } : ctx.quoted?.type === 'imageMessage' ? { msg: ctx.quoted, body: ctx.quoted.body } : null
  const image = src ? { data: (await ctx.download(src.msg)).toString('base64'), mime: src.body.mimetype ?? 'image/jpeg' } : null
  await ctx.sock.sendPresenceUpdate('composing', ctx.jid)
  const context = ctx.quoted?.text ? `(Replying to this message: "${ctx.quoted.text}")\n\n` : ''
  await ctx.reply(await ask(ctx.app, ctx.jid, context + prompt, image))
}

export default {
  name: 'ai', commands: ['ai', 'ask', 'aiclear', 'autoai'], category: 'ai', cooldown: 3,
  description: 'Chat with an AI model. Send/reply to an image to ask about it. autoai on|off answers every DM (owner).',
  usage: 'ai <question> | aiclear | autoai on|off',
  async onMessage(ctx) {
    if (ctx.isGroup || ctx.command || ctx.m.key.fromMe || !ctx.text) return
    if (!ctx.app.db.get(ctx.jid, 'autoai')) return
    try { await answer(ctx, ctx.text) } catch (err) { await ctx.reply(`AI error: ${err.message}`) }
  },
  async run(ctx) {
    if (ctx.command === 'aiclear') { clearHistory(ctx.jid); return ctx.reply('Conversation memory cleared.') }
    if (ctx.command === 'autoai') {
      if (!ctx.isOwner) return ctx.reply('Owner only.')
      const v = parseOnOff(ctx.args[0])
      if (v === null) return ctx.reply('Usage: autoai on|off (in a private chat)')
      ctx.app.db.set(ctx.jid, 'autoai', v)
      return ctx.reply(`autoai is now ${v ? 'on' : 'off'} for this chat.`)
    }
    if (!ctx.query && ctx.type !== 'imageMessage') return ctx.reply(`Usage: ${ctx.config.prefix}ai <question>`)
    await answer(ctx, ctx.query || 'Describe this image.')
  },
}

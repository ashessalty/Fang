import { num } from '../../lib/util.js'

export default {
  name: 'whoami', commands: ['whoami', 'jid'], category: 'general',
  description: 'Show phone-number / LID identifiers for you or a mentioned user', usage: 'whoami [@user]',
  async run(ctx) {
    const t = ctx.target() ?? ctx.senderJid
    const map = ctx.sock.signalRepository?.lidMapping
    let pn = null, lid = null
    try {
      if (t.endsWith('@lid')) pn = await map?.getPNForLID?.(t)
      else lid = await map?.getLIDForPN?.(t)
    } catch {}
    await ctx.reply([
      `User: ${t}`,
      pn && `Phone: +${num(pn)}`,
      lid && `LID: ${lid}`,
      ctx.senderAlt && !ctx.target() && `Alt: ${ctx.senderAlt}`,
      `Chat: ${ctx.jid}`,
      `Owner: ${ctx.isOwner ? 'yes' : 'no'}`,
    ].filter(Boolean).join('\n'))
  },
}

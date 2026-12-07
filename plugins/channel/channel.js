const codeOf = (s = '') => s.match(/channel\/([\w-]+)/)?.[1] ?? s

export default {
  name: 'channel', commands: ['channel'], category: 'channel',
  description: 'WhatsApp Channels: info | follow | unfollow | mute | unmute | create',
  usage: 'channel info <link|jid> | follow|unfollow|mute|unmute <link|jid> | create Name | description',
  async run(ctx) {
    const { sock } = ctx
    const [sub, target] = ctx.args
    const usage = `Usage: ${ctx.config.prefix}${this.usage}`
    if (!sub) return ctx.reply(usage)

    if (sub === 'create') {
      if (!ctx.isOwner) return ctx.reply('Owner only.')
      const [name, desc] = ctx.args.slice(1).join(' ').split('|').map((s) => s.trim())
      if (!name) return ctx.reply(usage)
      const meta = await sock.newsletterCreate(name, desc)
      return ctx.reply(`Created *${meta.name}*\n${meta.id}`)
    }
    if (!target) return ctx.reply(usage)

    const isJid = target.endsWith('@newsletter')
    const meta = await sock.newsletterMetadata(isJid ? 'jid' : 'invite', isJid ? target : codeOf(target))
    if (!meta) return ctx.reply('Channel not found.')

    if (sub === 'info')
      return ctx.reply([
        `*${meta.name}*`, meta.id, `Subscribers: ${meta.subscribers ?? meta.subscribers_count ?? '?'}`,
        meta.verification && `Verification: ${meta.verification}`, meta.description && `\n${meta.description}`,
      ].filter(Boolean).join('\n'))

    const fns = { follow: 'newsletterFollow', unfollow: 'newsletterUnfollow', mute: 'newsletterMute', unmute: 'newsletterUnmute' }
    if (!fns[sub]) return ctx.reply(usage)
    if (!ctx.isOwner) return ctx.reply('Owner only.')
    await sock[fns[sub]](meta.id)
    await ctx.react('✅')
  },
}

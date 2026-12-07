const setters = {
  lastseen: 'updateLastSeenPrivacy', online: 'updateOnlinePrivacy', profile: 'updateProfilePicturePrivacy',
  status: 'updateStatusPrivacy', readreceipts: 'updateReadReceiptsPrivacy',
  groupadd: 'updateGroupsAddPrivacy', calls: 'updateCallPrivacy', messages: 'updateMessagesPrivacy',
}

export default {
  name: 'privacy', commands: ['privacy', 'setprivacy'], category: 'owner', ownerOnly: true,
  description: 'View privacy settings, or change one', usage: `setprivacy <${Object.keys(setters).join('|')}> <value>`,
  async run(ctx) {
    if (ctx.command === 'privacy') {
      const s = await ctx.sock.fetchPrivacySettings(true)
      return ctx.reply(Object.entries(s).map(([k, v]) => `${k}: ${v}`).join('\n'))
    }
    const [what, value] = ctx.args
    if (!setters[what] || !value)
      return ctx.reply(`Usage: ${ctx.config.prefix}setprivacy <${Object.keys(setters).join('|')}> <all|contacts|contact_blacklist|none|match_last_seen|known>`)
    await ctx.sock[setters[what]](value)
    await ctx.react('✅')
  },
}

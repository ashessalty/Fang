const durations = { off: 0, '24h': 86400, '7d': 604800, '90d': 7776000 }

export default {
  name: 'gsettings', category: 'group', groupOnly: true, admin: true, botAdmin: true,
  commands: ['mute', 'unmute', 'lock', 'unlock', 'setname', 'setdesc', 'link', 'revoke', 'ephemeral', 'approval', 'addmode'],
  description: 'Group settings: mute/unmute (who can send), lock/unlock (who can edit info), setname, setdesc, link, revoke, ephemeral <off|24h|7d|90d>, approval <on|off>, addmode <admin|all>',
  async run(ctx) {
    const { sock, jid, query, args } = ctx
    const done = () => { ctx.app.groupCache.delete(jid); return ctx.react('✅') }
    switch (ctx.command) {
      case 'mute': await sock.groupSettingUpdate(jid, 'announcement'); return done()
      case 'unmute': await sock.groupSettingUpdate(jid, 'not_announcement'); return done()
      case 'lock': await sock.groupSettingUpdate(jid, 'locked'); return done()
      case 'unlock': await sock.groupSettingUpdate(jid, 'unlocked'); return done()
      case 'setname': if (!query) return ctx.reply('Give me a name.'); await sock.groupUpdateSubject(jid, query); return done()
      case 'setdesc': await sock.groupUpdateDescription(jid, query || undefined); return done()
      case 'link': return ctx.reply(`https://chat.whatsapp.com/${await sock.groupInviteCode(jid)}`)
      case 'revoke': return ctx.reply(`New link: https://chat.whatsapp.com/${await sock.groupRevokeInvite(jid)}`)
      case 'ephemeral': {
        const s = durations[args[0]]
        if (s === undefined) return ctx.reply('Usage: ephemeral <off|24h|7d|90d>')
        await sock.groupToggleEphemeral(jid, s); return done()
      }
      case 'approval': await sock.groupJoinApprovalMode(jid, args[0] === 'on' ? 'on' : 'off'); return done()
      case 'addmode': await sock.groupMemberAddMode(jid, args[0] === 'all' ? 'all_member_add' : 'admin_add'); return done()
    }
  },
}

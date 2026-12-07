import { jidNormalizedUser } from 'baileys'

export default {
  name: 'account', commands: ['setbotname', 'setbio', 'setpp', 'delpp'], category: 'owner', ownerOnly: true,
  description: "Edit the bot account's profile: setbotname <text>, setbio <text>, setpp (reply to / send an image), delpp",
  async run(ctx) {
    const { sock } = ctx
    const me = jidNormalizedUser(sock.user.id)
    switch (ctx.command) {
      case 'setbotname': if (!ctx.query) return ctx.reply('Give me a name.'); await sock.updateProfileName(ctx.query); break
      case 'setbio': await sock.updateProfileStatus(ctx.query); break
      case 'delpp': await sock.removeProfilePicture(me); break
      case 'setpp': {
        const src = ctx.quoted?.type === 'imageMessage' ? ctx.quoted : ctx.type === 'imageMessage' ? ctx.m : null
        if (!src) return ctx.reply('Reply to an image, or send an image with the caption .setpp')
        await sock.updateProfilePicture(me, await ctx.download(src))
      }
    }
    await ctx.react('✅')
  },
}

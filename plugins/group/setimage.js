import { ffmpeg } from '../../lib/media.js'

export default {
  name: 'setgroupicon', commands: ['setimagen', 'setppgc', 'setppgrup', 'setppgroup'],
  category: 'group', groupOnly: true, admin: true, botAdmin: true,
  description: 'Change the group icon from a replied image', usage: 'setppgroup (reply to an image)',
  async run(ctx) {
    const src = ctx.quoted?.type === 'imageMessage' ? ctx.quoted : ctx.type === 'imageMessage' ? ctx.m : null
    if (!src) return ctx.reply('Reply to an image.')

    try {
      const jpeg = await ffmpeg(ctx.config, await ctx.download(src), 'img', 'jpg', [
        '-vf', 'scale=720:720:force_original_aspect_ratio=decrease', '-frames:v', '1',
      ])
      await ctx.sock.updateProfilePicture(ctx.jid, jpeg)
      await ctx.react('✅')
    } catch (err) {
      await ctx.reply(`Could not change the group icon: ${err?.message ?? err}`)
    }
  },
}

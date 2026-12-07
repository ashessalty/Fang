import { findEndpoint, call } from '../../lib/drextrash.js'

export default {
  name: 'tiktokstalk', commands: ['ttstalk', 'tiktokstalk'], category: 'tools',
  description: 'Look up a public TikTok profile', usage: 'ttstalk <username>',
  async run(ctx) {
    const username = (ctx.query || '').replace(/^@/, '').trim()
    if (!username) return ctx.reply(`Usage: ${ctx.config.prefix}ttstalk <username>`)

    try {
      const res = await call(findEndpoint('/social/ttstalk'), { username })
      const u = res.data?.result
      if (!u) return ctx.reply('Profile not found.')

      const text = [
        `👤 *${u.name || u.username}*${u.verified ? ' ✅' : ''}`,
        `@${u.username}`,
        `Followers: ${u.followers ?? '-'}`,
        `Following: ${u.following ?? '-'}`,
        `Likes: ${u.likes ?? '-'}`,
        `Videos: ${u.videos ?? '-'}`,
        u.bio && `Bio: ${u.bio}`,
      ].filter(Boolean).join('\n')

      if (u.avatar) {
        try {
          await ctx.reply({ image: { url: u.avatar }, caption: text })
          return
        } catch {
          // Fall back to text if the avatar can't be fetched.
        }
      }
      await ctx.reply(text)
    } catch (err) {
      await ctx.reply(`TikTok lookup failed: ${err?.message ?? err}`)
    }
  },
}

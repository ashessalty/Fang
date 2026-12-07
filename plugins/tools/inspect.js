import * as baileys from 'baileys'

const extractGroupMetadata = (result) => {
  const group = baileys.getBinaryNodeChild(result, 'group')
  if (!group) return null
  const descChild = baileys.getBinaryNodeChild(group, 'description')
  const desc = descChild ? baileys.getBinaryNodeChild(descChild, 'body')?.content : undefined
  return {
    id: group.attrs.id.includes('@') ? group.attrs.id : baileys.jidEncode(group.attrs.id, 'g.us'),
    subject: group.attrs.subject,
    creation: group.attrs.creation
      ? new Date(+group.attrs.creation * 1000).toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC'
      : '',
    owner: group.attrs.creator
      ? 'wa.me/' + baileys.jidNormalizedUser(group.attrs.creator).split('@')[0]
      : group.attrs.id.includes('-') ? 'wa.me/' + group.attrs.id.split('-')[0] : '',
    desc,
  }
}

export default {
  name: 'inspect', commands: ['inspect'], category: 'tools',
  description: 'Inspect a group from its invite link', usage: 'inspect <chat.whatsapp.com/...>',
  async run(ctx) {
    const text = ctx.query || ''
    const [, code] = text.match(/chat\.whatsapp\.com\/(?:invite\/)?([0-9A-Za-z]{20,24})/i) || []
    if (!code) return ctx.reply(`Usage: ${ctx.config.prefix}inspect <group invite link>`)

    try {
      const res = await ctx.sock.query({
        tag: 'iq',
        attrs: { type: 'get', xmlns: 'w:g2', to: '@g.us' },
        content: [{ tag: 'invite', attrs: { code } }],
      })
      const data = extractGroupMetadata(res)
      if (!data) return ctx.reply('Could not read that group.')

      const txt = [
        `ID: ${data.id}`,
        `Name: ${data.subject}`,
        data.creation && `Created: ${data.creation}`,
        data.owner && `Owner: ${data.owner}`,
        data.desc && `\n${data.desc}`,
      ].filter(Boolean).join('\n')

      const pp = await ctx.sock.profilePictureUrl(data.id, 'image').catch(() => null)
      if (pp) return ctx.reply({ image: { url: pp }, caption: txt })
      await ctx.reply(txt)
    } catch (err) {
      await ctx.reply(`Inspect failed: ${err?.message ?? err}`)
    }
  },
}

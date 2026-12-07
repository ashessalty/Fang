const FILE_ID = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)|docs\.google\.com\/[^/]+\/d\/)([\w-]{20,})/

export default {
  name: 'gdrive', commands: ['gdrive'], category: 'downloaders', cooldown: 10,
  description: 'Download a public Google Drive file', usage: 'gdrive <Google Drive link>',
  async run(ctx) {
    const link = ctx.args[0] || ctx.query
    const id = String(link || '').match(FILE_ID)?.[1]
    if (!id) return ctx.reply(`Usage: ${ctx.config.prefix}gdrive <Google Drive link>`)

    try {
      let res = await fetch(`https://drive.google.com/uc?export=download&id=${id}`, {
        redirect: 'follow',
        signal: AbortSignal.timeout(120_000),
      })
      let type = res.headers.get('content-type') || ''

      // Large files come back as an HTML confirmation page with a token.
      if (/text\/html/i.test(type)) {
        const html = await res.text()
        const token = html.match(/confirm=([0-9A-Za-z_-]+)/)?.[1] ?? html.match(/name="confirm" value="([^"]+)"/)?.[1]
        if (!token) throw new Error('file not found or not public')
        res = await fetch(`https://drive.google.com/uc?export=download&confirm=${token}&id=${id}`, {
          signal: AbortSignal.timeout(120_000),
        })
        type = res.headers.get('content-type') || ''
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      if (/text\/html/i.test(type)) throw new Error('file not found or not public')

      const buffer = Buffer.from(await res.arrayBuffer())
      const disposition = res.headers.get('content-disposition') || ''
      const fileName = decodeURIComponent(disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] || `gdrive-${id}`)
      await ctx.reply({ document: buffer, mimetype: type.split(';')[0] || 'application/octet-stream', fileName })
    } catch (err) {
      await ctx.reply(`Google Drive download failed: ${err?.message ?? err}`)
    }
  },
}

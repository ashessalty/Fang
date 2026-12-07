const FILE_ID = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)|docs\.google\.com\/[^/]+\/d\/)([\w-]{20,})/
const MAX_BYTES = 100 * 1024 * 1024 // cap in memory; WhatsApp documents are limited anyway

// Read a response body while enforcing a size limit (no OOM on huge files).
async function readCapped(res, max = MAX_BYTES) {
  const len = Number(res.headers.get('content-length') || 0)
  if (len > max) throw new Error(`file too large (${Math.round(len / 1048576)} MB, max ${max / 1048576} MB)`)
  if (!res.body) return Buffer.from(await res.arrayBuffer())
  const reader = res.body.getReader()
  const parts = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > max) {
      await reader.cancel()
      throw new Error(`file too large (max ${max / 1048576} MB)`)
    }
    parts.push(Buffer.from(value))
  }
  return Buffer.concat(parts)
}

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

      const buffer = await readCapped(res)
      const disposition = res.headers.get('content-disposition') || ''
      const fileName = decodeURIComponent(disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] || `gdrive-${id}`)
      await ctx.reply({ document: buffer, mimetype: type.split(';')[0] || 'application/octet-stream', fileName })
    } catch (err) {
      await ctx.reply(`Google Drive download failed: ${err?.message ?? err}`)
    }
  },
}

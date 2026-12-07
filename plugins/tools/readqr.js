const READ_URL = 'https://api.qrserver.com/v1/read-qr-code/'

export default {
  name: 'readqr', commands: ['readqr', 'qrread'], category: 'tools', cooldown: 5,
  description: 'Read the QR code in a replied image', usage: 'readqr (reply to an image)',
  async run(ctx) {
    const src = ctx.type === 'imageMessage' ? ctx.m : ctx.quoted?.type === 'imageMessage' ? ctx.quoted : null
    if (!src) return ctx.reply('Reply to an image with a QR code.')

    try {
      const buffer = await ctx.download(src)
      const form = new FormData()
      form.append('file', new Blob([buffer], { type: src.body?.mimetype || 'image/png' }), 'qr.png')

      const res = await fetch(READ_URL, { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      const symbol = (await res.json())?.[0]?.symbol?.[0]
      if (symbol?.error) throw new Error(symbol.error)
      if (!symbol?.data) return ctx.reply('No QR code found in that image.')
      await ctx.reply(`📷 QR content:\n${symbol.data}`)
    } catch (err) {
      await ctx.reply(`Could not read the QR code: ${err?.message ?? err}`)
    }
  },
}

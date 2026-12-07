import { getContentType } from 'baileys'
import { unwrap } from '../../lib/util.js'

const WRAPPERS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension']
const isViewOnce = (message) => WRAPPERS.some((k) => message?.[k])

export default {
  name: 'readviewonce', commands: ['readviewonce', 'read', 'revelar', 'readvo', 'rvo', 'vv'], category: 'tools',
  description: 'Re-send a view-once message as normal media or text',
  usage: 'rvo (reply to a view-once message)',
  async run(ctx) {
    const q = ctx.quoted
    if (!q) return ctx.reply('Reply to a view-once message.')

    // The quoted copy often lacks the media keys (mediaKey/directPath);
    // the original stored when it arrived still has them.
    const original = ctx.app.store.get(q.key)
    const source = original?.message ? original : q
    const raw = source.message
    if (!isViewOnce(raw) && !q.viewOnce) return ctx.reply('That is not a view-once message.')

    const content = unwrap(raw)
    const type = getContentType(content)
    const body = content?.[type]
    if (!type) return ctx.reply('I could not read that message.')

    if (type === 'conversation' || type === 'extendedTextMessage') {
      const text = typeof body === 'string' ? body : body?.text
      if (!text) return ctx.reply('No text found.')
      return ctx.reply(text)
    }

    const buffer = await ctx.download(source).catch(() => null)
    if (!buffer?.length) return ctx.reply('I could not download it (the original message may be gone).')

    const caption = body?.caption || ''
    const payload =
      type === 'imageMessage' ? { image: buffer, caption } :
      type === 'videoMessage' ? { video: buffer, caption, mimetype: body?.mimetype || 'video/mp4' } :
      type === 'audioMessage' ? { audio: buffer, mimetype: body?.mimetype || 'audio/ogg; codecs=opus', ptt: !!body?.ptt } :
      type === 'stickerMessage' ? { sticker: buffer } :
      { document: buffer, mimetype: body?.mimetype || 'application/octet-stream', fileName: body?.fileName || `viewonce-${Date.now()}`, caption }
    await ctx.reply(payload)
  },
}

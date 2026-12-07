import { ffmpeg } from '../../lib/media.js'

// Reads width/height from the first JPEG SOF marker.
function jpegSize(buf) {
  let i = 2
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue }
    const marker = buf[i + 1]
    const len = buf.readUInt16BE(i + 2)
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
    if (isSof) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }
    i += 2 + len
  }
  throw new Error('Could not read the JPEG size')
}

// Wraps one JPEG in a minimal PDF (no dependencies).
function imageToPdf(jpeg) {
  const { width, height } = jpegSize(jpeg)
  const chunks = []
  const offsets = []
  let offset = 0
  const push = (part) => {
    const buf = Buffer.isBuffer(part) ? part : Buffer.from(part, 'latin1')
    chunks.push(buf)
    offset += buf.length
  }
  const object = (n, header, stream) => {
    offsets[n] = offset
    push(`${n} 0 obj\n<< ${header} >>\n`)
    if (stream) {
      push('stream\n')
      push(stream)
      push('\nendstream\n')
    }
    push('endobj\n')
  }

  push('%PDF-1.4\n')
  object(1, '/Type /Catalog /Pages 2 0 R')
  object(2, '/Type /Pages /Kids [3 0 R] /Count 1')
  object(3, `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R`)
  object(4, `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length}`, jpeg)
  const content = `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ\n`
  object(5, `/Length ${content.length}`, content)

  const xref = offset
  push('xref\n0 6\n0000000000 65535 f \n')
  for (let n = 1; n <= 5; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`)
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return Buffer.concat(chunks)
}

export default {
  name: 'topdf', commands: ['topdf'], category: 'tools', cooldown: 10,
  description: 'Convert an image into a PDF document',
  usage: 'topdf [file name] (reply to an image)',
  async run(ctx) {
    const src = ctx.type === 'imageMessage' ? ctx.m : ctx.quoted?.type === 'imageMessage' ? ctx.quoted : null
    if (!src) return ctx.reply('Reply to an image (or send one with .topdf as the caption).')

    const name = ctx.query || ctx.pushName || 'document'
    const jpeg = await ffmpeg(ctx.config, await ctx.download(src), 'img', 'jpg', ['-frames:v', '1'])
    await ctx.reply({ document: imageToPdf(jpeg), mimetype: 'application/pdf', fileName: `${name}.pdf` })
  },
}

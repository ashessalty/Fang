import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import webp from 'node-webpmux'

export function run(bin, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts })
    const out = [], err = []
    p.stdout.on('data', (d) => out.push(d))
    p.stderr.on('data', (d) => err.push(d))
    p.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`"${bin}" is not installed or not in PATH`) : e))
    p.on('close', (code) =>
      code === 0
        ? resolve(Buffer.concat(out).toString())
        : reject(new Error(Buffer.concat(err).toString().trim().split('\n').slice(-3).join(' ') || `${bin} exited with ${code}`)))
  })
}

export const tmpPath = (ext) => path.join(os.tmpdir(), `fang-${crypto.randomBytes(6).toString('hex')}.${ext}`)

export async function ffmpeg(config, buffer, inExt, outExt, args = []) {
  const i = tmpPath(inExt), o = tmpPath(outExt)
  await fs.writeFile(i, buffer)
  try {
    await run(config.ffmpeg, ['-y', '-loglevel', 'error', '-i', i, ...args, o])
    return await fs.readFile(o)
  } finally {
    await Promise.allSettled([fs.rm(i, { force: true }), fs.rm(o, { force: true })])
  }
}

// WhatsApp reads the pack name / author from an EXIF block inside the webp
export async function addExif(buf, pack = '', author = '') {
  const json = { 'sticker-pack-id': crypto.randomBytes(16).toString('hex'), 'sticker-pack-name': pack, 'sticker-pack-publisher': author, emojis: ['😀'] }
  const head = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
  const body = Buffer.from(JSON.stringify(json), 'utf8')
  const exif = Buffer.concat([head, body])
  exif.writeUIntLE(body.length, 14, 4)
  const img = new webp.Image()
  await img.load(buf)
  img.exif = exif
  return img.save(null)
}

export async function toSticker(config, buffer, { video = false, crop = false, pack, author } = {}) {
  const fit = crop
    ? 'scale=512:512:force_original_aspect_ratio=increase,crop=512:512'
    : 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000'
  const args = ['-vf', video ? `${fit},fps=12` : fit, '-c:v', 'libwebp', '-lossless', '0', '-q:v', video ? '45' : '70', '-compression_level', '6', '-loop', '0', '-an']
  args.push(...(video ? ['-t', '7'] : ['-frames:v', '1']))
  const out = await ffmpeg(config, buffer, video ? 'mp4' : 'img', 'webp', args)
  return addExif(out, pack ?? config.sticker.pack, author ?? config.sticker.author)
}

export const effects = {
  bass: ['-af', 'equalizer=f=54:width_type=o:width=2:g=20'],
  nightcore: ['-af', 'asetrate=44100*1.25,aresample=44100'],
  chipmunk: ['-af', 'asetrate=44100*1.6,aresample=44100'],
  deep: ['-af', 'asetrate=44100*0.8,aresample=44100'],
  slow: ['-af', 'atempo=0.7'],
  fast: ['-af', 'atempo=1.5'],
  reverse: ['-af', 'areverse'],
  echo: ['-af', 'aecho=0.8:0.9:1000:0.3'],
  vibrato: ['-af', 'vibrato=f=6.5'],
}

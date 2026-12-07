import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const exec = promisify(execFile)
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

const git = async (args) => {
  const { stdout, stderr } = await exec('git', args, { cwd: ROOT, timeout: 120_000, maxBuffer: 1024 * 1024 })
  return (stdout || stderr || '').trim()
}

export default {
  name: 'update', commands: ['update', 'upgrade'], category: 'owner', ownerOnly: true,
  description: 'Check for or install FANG updates from the git remote',
  usage: 'update | update check | update now',
  async run(ctx) {
    const sub = (ctx.args[0] || 'check').toLowerCase()
    const { prefix } = ctx.config

    if (sub === 'now' || sub === 'install') {
      await ctx.reply('Pulling the latest update...')
      const before = await git(['rev-parse', 'HEAD'])
      let out
      try {
        out = await git(['pull', '--ff-only'])
      } catch (err) {
        const detail = String(err.stderr || err.stdout || err.message || err).trim().split('\n').slice(-4).join('\n')
        return ctx.reply(`Update failed (commit or stash your changes first):\n${detail}`)
      }
      const after = await git(['rev-parse', 'HEAD'])
      if (before === after) return ctx.reply('Already up to date.')
      await ctx.reply(`Updated:\n${out.slice(0, 1500)}\n\nRestarting...`)
      if (typeof process.send === 'function') process.send('restart')
      return
    }

    if (sub !== 'check') return ctx.reply(`Usage: ${prefix}update [check|now]`)

    await ctx.reply('Checking for updates...')
    await git(['fetch', '--quiet'])
    const branch = await git(['rev-parse', '--abbrev-ref', 'HEAD'])
    const behind = Number(await git(['rev-list', '--count', `HEAD..origin/${branch}`]))
    if (!behind) return ctx.reply(`FANG is up to date (${branch}: ${await git(['log', '-1', '--format=%h %s'])}).`)
    const last = await git(['log', '-1', '--format=%h %s', `origin/${branch}`])
    return ctx.reply(`${behind} update(s) available on origin/${branch}:\nlatest: ${last}\n\nSend ${prefix}update now to install.`)
  },
}

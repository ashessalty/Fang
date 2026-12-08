// .sessionid — import a session ID (from the Fang pair site, lib/pair-site.js,
// or a backup) as this bot's WhatsApp session, then restart on that account.
// The previous session is kept in <sessionDir>.bak so a bad import is recoverable.
import fs from 'node:fs'
import { decodeSessionBundle, writeSessionFiles } from '../../lib/session-bundle.js'

export default {
  name: 'sessionid', commands: ['sessionid', 'session'], category: 'owner',
  ownerOnly: true, private: true,
  description: 'Import a session ID as this bot\'s WhatsApp account and restart on it.',
  usage: 'sessionid FANG1... (or quote a message containing the ID)',
  async run(ctx) {
    const bundle = (ctx.query || ctx.quoted?.text || '').trim()
    if (!bundle) {
      return ctx.reply(`Usage: ${ctx.config.prefix}${this.usage}\nThe session ID is the long FANG1... string the pair site gives you.`)
    }

    let files
    try {
      files = decodeSessionBundle(bundle, process.env.FANG_SESSION_KEY)
    } catch (err) {
      return ctx.reply(`That does not look like a valid session ID: ${err.message}`)
    }
    if (!files['creds.json']) {
      return ctx.reply('That bundle has no creds.json — it is not a WhatsApp session.')
    }

    await ctx.reply('Session imported. Restarting on that account now...\n(Previous session kept in ' + ctx.config.sessionDir + '.bak)')

    // Validate first, then swap: the old folder is renamed aside, never
    // deleted, so a session that WhatsApp rejects can be restored by hand.
    const dir = ctx.config.sessionDir
    const bak = `${dir}.bak`
    if (fs.existsSync(dir)) {
      fs.rmSync(bak, { recursive: true, force: true })
      fs.renameSync(dir, bak)
    }
    writeSessionFiles(dir, files)

    ctx.app.db.flush()
    // The launcher (index.js) restarts us on 'restart'; a direct `node main.js`
    // run just exits with a restart-worthy code.
    if (process.send) process.send('restart')
    else process.exit(3)
  },
}
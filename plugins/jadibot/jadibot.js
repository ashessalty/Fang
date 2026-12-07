import fs from 'node:fs'
import path from 'node:path'
import { startBot } from '../../lib/bot.js'

export default {
  name: 'jadibot', commands: ['jadibot', 'stopbot', 'bots'], category: 'jadibot',
  description: 'Run FANG on your own number: .jadibot (in a private chat) gives you a pairing code. stopbot removes it. bots lists them (owner).',
  async run(ctx) {
    const { app, config } = ctx
    const { subBots } = config
    if (ctx.command === 'bots') {
      if (!ctx.isOwner) return ctx.reply('Owner only.')
      return ctx.reply([...app.bots.keys()].map((id) => `${id}${app.bots.get(id).sock?.user ? ' (online)' : ''}`).join('\n'))
    }
    if (!subBots.enabled) return ctx.reply('Sub-bots are disabled.')
    if (ctx.isGroup) return ctx.reply('Please use this in a private chat with me, the pairing code is personal.')

    const number = ctx.sender.replace(/\D/g, '')
    const id = `sub-${number}`
    if (ctx.command === 'stopbot') {
      const bot = app.bots.get(id)
      if (!bot) return ctx.reply('You don’t have a sub-bot running.')
      await bot.logout()
      return ctx.reply('Your sub-bot was stopped and its session removed.')
    }
    if (app.bots.has(id)) return ctx.reply('Your sub-bot is already running. Use stopbot to remove it.')
    if (app.bots.size - 1 >= subBots.max) return ctx.reply('All sub-bot slots are in use right now.')

    await ctx.reply('Starting your bot... a pairing code will arrive in a few seconds.\nThen: WhatsApp → Linked devices → Link with phone number → enter the code.')
    const dir = path.join(subBots.dir, number)
    startBot(app, {
      id, sessionDir: dir, pairingNumber: number,
      onPairingCode: (code) => ctx.send(`Your pairing code: *${code}*`),
      onFatal: () => {
        fs.rmSync(dir, { recursive: true, force: true })
        ctx.send('Your sub-bot session ended. Send .jadibot to link again.').catch(() => {})
      },
    })
  },
}

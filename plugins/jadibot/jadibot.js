import fs from 'node:fs'
import path from 'node:path'
import { DisconnectReason } from 'baileys'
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

    // pairing needs the phone number: ctx.sender may be a LID, so prefer the
    // phone-number JID (participantAlt / remoteJidAlt) when it is known
    const phoneJid = [ctx.senderAlt, ctx.senderJid].find((j) => j?.endsWith('@s.whatsapp.net'))
    const number = String(phoneJid ?? ctx.sender).replace(/\D/g, '')
    const id = `sub-${number}`
    const running = app.bots.get(id) ?? app.bots.get(`sub-${ctx.sender.replace(/\D/g, '')}`)
    if (ctx.command === 'stopbot') {
      if (!running) return ctx.reply('You don’t have a sub-bot running.')
      await running.logout()
      return ctx.reply('Your sub-bot was stopped and its session removed.')
    }
    if (running) return ctx.reply('Your sub-bot is already running. Use stopbot to remove it.')
    if (app.bots.size - 1 >= subBots.max) return ctx.reply('All sub-bot slots are in use right now.')

    await ctx.reply('Starting your bot... a pairing code will arrive in a few seconds.\nThen: WhatsApp → Linked devices → Link with phone number → enter the code.')
    const dir = path.join(subBots.dir, number)
    startBot(app, {
      id, sessionDir: dir, pairingNumber: number,
      onPairingCode: (code) => ctx.send(`Your pairing code: *${code}*`),
      onFatal: (code) => {
        // A replaced connection means the same session was opened somewhere
        // else (a second instance), not that the link is gone: keep the files.
        if (code === DisconnectReason.loggedOut) fs.rmSync(dir, { recursive: true, force: true })
        const text = code === DisconnectReason.connectionReplaced
          ? 'Another instance connected with your sub-bot session. Send .stopbot to remove it, or .jadibot to start it again.'
          : 'Your sub-bot session ended. Send .jadibot to link again.'
        ctx.send(text).catch(() => {})
      },
    })
  },
}

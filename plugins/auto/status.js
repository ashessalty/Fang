import { jidNormalizedUser } from 'baileys'
import { sleep, pick, num, parseOnOff } from '../../lib/util.js'

const DEFAULT = { view: false, react: false, emojis: null, allow: [], block: [] }
const load = (db) => ({ ...DEFAULT, ...db.getGlobal('status', {}) })
let queue = Promise.resolve() // views are serialized with a random pause so they don't burst

export default {
  name: 'status', category: 'auto', ownerOnly: true,
  commands: ['autostatus', 'statusreact', 'statusemoji', 'statusfilter'],
  description: 'Auto-view (and optionally react to) contacts’ statuses, with allow/block lists',
  usage: 'autostatus on|off | statusreact on|off | statusemoji 💚 🔥 | statusfilter allow|block <numbers> | statusfilter clear',

  async onStatus(ctx) {
    const s = load(ctx.app.db)
    if (!s.view || ctx.m.key.fromMe) return
    const ids = [ctx.senderJid, ctx.senderAlt].filter(Boolean).map(num)
    if (s.allow.length && !ids.some((i) => s.allow.includes(i))) return
    if (ids.some((i) => s.block.includes(i))) return

    const [min, max] = ctx.config.status.delay
    queue = queue.then(async () => {
      try {
        await sleep(min + Math.random() * (max - min))
        await ctx.sock.readMessages([ctx.m.key])
        if (s.react) {
          const text = pick(s.emojis?.length ? s.emojis : ctx.config.status.emojis)
          const me = jidNormalizedUser(ctx.sock.user.id)
          await ctx.sock.sendMessage('status@broadcast', { react: { key: ctx.m.key, text } },
            { statusJidList: [ctx.m.key.participant, me].filter(Boolean) })
        }
      } catch (err) { ctx.log.warn({ err }, 'status view failed') }
    })
  },

  async run(ctx) {
    const { db } = ctx.app
    const s = load(db)
    const save = () => db.setGlobal('status', s)
    const [a, ...rest] = ctx.args
    const toggle = (key) => {
      const v = parseOnOff(a)
      if (v === null) return false
      s[key] = v; save()
      return true
    }

    switch (ctx.command) {
      case 'autostatus':
        if (!a) return ctx.reply([
          `Auto-view: ${s.view ? 'on' : 'off'}`, `Auto-react: ${s.react ? 'on' : 'off'}`,
          `Emojis: ${(s.emojis?.length ? s.emojis : ctx.config.status.emojis).join(' ')}`,
          `Only from: ${s.allow.length ? s.allow.join(', ') : 'everyone'}`,
          s.block.length && `Ignoring: ${s.block.join(', ')}`,
        ].filter(Boolean).join('\n'))
        if (!toggle('view')) return ctx.reply('Usage: autostatus on|off')
        return ctx.reply(`Auto-view statuses: ${s.view ? 'on' : 'off'}`)
      case 'statusreact':
        if (!toggle('react')) return ctx.reply('Usage: statusreact on|off')
        return ctx.reply(`Status reactions: ${s.react ? 'on' : 'off'}`)
      case 'statusemoji':
        s.emojis = ctx.args; save()
        return ctx.reply(s.emojis.length ? `Emojis: ${s.emojis.join(' ')}` : 'Back to the default emojis.')
      case 'statusfilter': {
        if (a === 'clear') { s.allow = []; s.block = []; save(); return ctx.reply('Filters cleared.') }
        if (!['allow', 'block'].includes(a)) return ctx.reply('Usage: statusfilter allow|block <numbers> | clear')
        const nums = rest.map((n) => n.replace(/\D/g, '')).filter(Boolean)
        const list = a === 'allow' ? 'allow' : 'block'
        s[list] = [...new Set([...s[list], ...nums])]; save()
        return ctx.reply(`${list}: ${s[list].join(', ') || '(empty)'}`)
      }
    }
  },
}

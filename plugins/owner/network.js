import { publicIp, redact, PROXY_RE } from '../../lib/network.js'
import { getProxies } from '../../lib/bot.js'

export default {
  name: 'network', commands: ['net', 'setproxy'], category: 'owner', ownerOnly: true,
  description: 'net: show the active proxy and public IP. setproxy <url>|off|default: change the proxy live.',
  usage: 'setproxy socks5://user:pass@host:1080 | setproxy http://host:3128 | setproxy off | setproxy default',
  async run(ctx) {
    const { app } = ctx
    if (ctx.command === 'setproxy') {
      const v = ctx.args[0]
      if (!v) return ctx.reply(`Usage: ${ctx.config.prefix}${this.usage}`)
      if (v === 'default') app.db.setGlobal('proxy', null)
      else if (v === 'off') app.db.setGlobal('proxy', 'off')
      else if (PROXY_RE.test(v)) app.db.setGlobal('proxy', v)
      else return ctx.reply('Use http://, https://, socks4://, socks5:// or socks5h:// URLs.')
      app.proxyIndex = 0
      await ctx.reply('Saved. Reconnecting through the new network...')
      for (const bot of app.bots.values()) bot.reconnect()
      return
    }
    const list = getProxies(app)
    const ip = await publicIp().catch((e) => `unreachable (${e.message})`)
    await ctx.reply([
      `Mode: ${list.length ? 'proxy' : 'direct'}`,
      list.length && `Active: ${redact(app.currentProxy ?? list[0])}`,
      list.length > 1 && `Pool: ${list.map(redact).join(', ')}`,
      `Public IP (as seen by websites): ${ip}`,
      `Bots online: ${[...app.bots.keys()].join(', ')}`,
    ].filter(Boolean).join('\n'))
  },
}

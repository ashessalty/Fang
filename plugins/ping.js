export default {
  name: 'ping', commands: ['ping', 'p'], category: 'general', description: 'Latency check (uses message edit)',
  async run(ctx) {
    const t = Date.now()
    const sent = await ctx.reply('Pinging...')
    await ctx.sock.sendMessage(ctx.jid, { text: `Pong! ${Date.now() - t}ms`, edit: sent.key })
  },
}

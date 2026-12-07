import os from 'node:os'
import { formatDuration } from '../../lib/util.js'

export default {
  name: 'info', commands: ['info', 'status', 'uptime'], category: 'general', description: 'Bot status',
  async run(ctx) {
    const mem = (process.memoryUsage().rss / 1048576).toFixed(0)
    await ctx.reply([
      `*${ctx.config.name}*`,
      `Uptime: ${formatDuration((Date.now() - ctx.app.startedAt) / 1000)}`,
      `Node: ${process.version} on ${os.platform()}`,
      `Memory: ${mem} MB`,
      `Plugins: ${ctx.plugins.plugins.size}`,
      `Cached messages: ${ctx.app.store.map.size}`,
      `Mode: ${ctx.app.db.getGlobal('mode', 'public')}`,
    ].join('\n'))
  },
}

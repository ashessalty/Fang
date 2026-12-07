import os from 'node:os'
import { formatDuration } from '../../lib/util.js'

export default {
  name: 'host', commands: ['host'], category: 'info',
  description: 'Show the machine running Fang', usage: 'host',
  async run(ctx) {
    const cpus = os.cpus()
    await ctx.reply([
      '🖥️ *Host*',
      `Platform: ${os.platform()} ${os.release()} (${os.arch()})`,
      `CPU: ${cpus[0]?.model ?? '?'} ×${cpus.length}`,
      `Memory: ${(os.freemem() / 1024 ** 3).toFixed(1)} / ${(os.totalmem() / 1024 ** 3).toFixed(1)} GB free`,
      `System uptime: ${formatDuration(os.uptime())}`,
      `Node: ${process.version}`,
      `Bot uptime: ${ctx.app.startedAt ? formatDuration((Date.now() - ctx.app.startedAt) / 1000) : '?'}`,
    ].join('\n'))
  },
}

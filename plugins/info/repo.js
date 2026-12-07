import { http } from '../../lib/util.js'

export default {
  name: 'repo', commands: ['script', 'repositorio', 'repo'], category: 'info',
  description: 'Show the Fang repository and its GitHub stats', usage: 'repo',
  async run(ctx) {
    const repo = ctx.config.repo || 'https://github.com/ashessalty/Fang'
    try {
      const data = await http('https://api.github.com/repos/ashessalty/Fang')
      await ctx.reply([
        `📦 *${data.full_name}*`,
        data.description && `_${data.description}_`,
        '',
        `⭐ Stars: ${data.stargazers_count}`,
        `🍴 Forks: ${data.forks_count}`,
        `🐛 Open issues: ${data.open_issues_count}`,
        `🕒 Updated: ${new Date(data.updated_at).toUTCString()}`,
        '',
        repo,
      ].filter(Boolean).join('\n'))
    } catch {
      await ctx.reply(`📦 *Fang*\n\n${repo}`)
    }
  },
}

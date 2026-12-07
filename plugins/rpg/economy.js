import { num, rand, formatDuration } from '../../lib/util.js'

const DAY = 864e5, HOUR = 36e5
const JOBS = ['fixed a server', 'walked dogs', 'delivered pizza', 'wrote a script', 'tutored a student', 'mowed lawns', 'repaired phones']

export default {
  name: 'economy', category: 'rpg',
  commands: ['balance', 'bal', 'daily', 'work', 'deposit', 'dep', 'withdraw', 'wd', 'give', 'pay', 'leaderboard', 'top'],
  description: 'Coins: balance, daily, work, deposit <n|all>, withdraw <n|all>, give @user <n>, leaderboard',
  usage: 'daily | work | dep 100 | give @user 50 | top',
  async run(ctx) {
    const u = ctx.user(), save = () => ctx.app.db.save(), cmd = ctx.command
    const amount = (arg, max) => (arg === 'all' ? max : Math.floor(Number(arg)))

    if (['balance', 'bal'].includes(cmd)) {
      const t = ctx.target(), tu = t ? ctx.app.db.user(num(t)) : u
      return ctx.send({ text: `💰 ${t ? `@${num(t)}` : 'You'}\nWallet: ${tu.coins}\nBank: ${tu.bank}`, mentions: t ? [t] : [] }, { quoted: ctx.m })
    }
    if (cmd === 'daily') {
      const wait = u.lastDaily + DAY - Date.now()
      if (wait > 0) return ctx.reply(`Come back in ${formatDuration(wait / 1000)}.`)
      u.coins += 500; u.lastDaily = Date.now(); save()
      return ctx.reply(`🎁 Daily reward: +500 coins. Wallet: ${u.coins}`)
    }
    if (cmd === 'work') {
      const wait = u.lastWork + HOUR - Date.now()
      if (wait > 0) return ctx.reply(`You’re tired. Try again in ${formatDuration(wait / 1000)}.`)
      const earn = rand(50, 200)
      u.coins += earn; u.lastWork = Date.now(); save()
      return ctx.reply(`💼 You ${JOBS[rand(0, JOBS.length - 1)]} and earned ${earn} coins.`)
    }
    if (['deposit', 'dep'].includes(cmd)) {
      const n = amount(ctx.args[0], u.coins)
      if (!(n >= 1) || n > u.coins) return ctx.reply(`Usage: ${ctx.config.prefix}dep <amount|all> (wallet: ${u.coins})`)
      u.coins -= n; u.bank += n; save()
      return ctx.reply(`🏦 Deposited ${n}. Bank: ${u.bank}`)
    }
    if (['withdraw', 'wd'].includes(cmd)) {
      const n = amount(ctx.args[0], u.bank)
      if (!(n >= 1) || n > u.bank) return ctx.reply(`Usage: ${ctx.config.prefix}wd <amount|all> (bank: ${u.bank})`)
      u.bank -= n; u.coins += n; save()
      return ctx.reply(`💵 Withdrew ${n}. Wallet: ${u.coins}`)
    }
    if (['give', 'pay'].includes(cmd)) {
      const t = ctx.target()
      // skip the number that was used as the target: `.give 1234 100` pays 100, not 1234
      const n = amount(ctx.args.find((a) => /^(\d+|all)$/.test(a) && a.length < 9 && num(a) !== num(t)), u.coins)
      if (!t || !(n >= 1)) return ctx.reply(`Usage: ${ctx.config.prefix}give @user <amount>`)
      if (ctx.senderIds.includes(num(t))) return ctx.reply('You can’t pay yourself.')
      if (n > u.coins) return ctx.reply(`You only have ${u.coins} coins.`)
      u.coins -= n; ctx.app.db.user(num(t)).coins += n; save()
      return ctx.send({ text: `Sent ${n} coins to @${num(t)}.`, mentions: [t] }, { quoted: ctx.m })
    }
    // leaderboard
    const rows = Object.entries(ctx.app.db.data.users).map(([id, x]) => [id, (x.coins ?? 0) + (x.bank ?? 0), x.name]).sort((a, b) => b[1] - a[1]).slice(0, 10)
    await ctx.reply(`🏆 *Richest users*\n${rows.map(([id, v, n], i) => `${i + 1}. ${n || `+${id}`} — ${v}`).join('\n')}`)
  },
}

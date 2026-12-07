// World clock. Uses Intl (built into Node) instead of moment-timezone.
const ZONES = [
  ['Peru', 'America/Lima'],
  ['Mexico', 'America/Mexico_City'],
  ['Bolivia', 'America/La_Paz'],
  ['Chile', 'America/Santiago'],
  ['Argentina', 'America/Argentina/Buenos_Aires'],
  ['Colombia', 'America/Bogota'],
  ['Ecuador', 'America/Guayaquil'],
  ['Costa Rica', 'America/Costa_Rica'],
  ['Cuba', 'America/Havana'],
  ['Guatemala', 'America/Guatemala'],
  ['Honduras', 'America/Tegucigalpa'],
  ['Nicaragua', 'America/Managua'],
  ['Panama', 'America/Panama'],
  ['Uruguay', 'America/Montevideo'],
  ['Venezuela', 'America/Caracas'],
  ['Paraguay', 'America/Asuncion'],
  ['New York', 'America/New_York'],
  ['Brazil', 'America/Sao_Paulo'],
  ['Jakarta', 'Asia/Jakarta'],
  ['Malabo', 'Africa/Malabo'],
]

function clock(timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date()).map((p) => [p.type, p.value]),
  )
  return `${parts.day}/${parts.month} ${parts.hour}:${parts.minute}`
}

export default {
  name: 'tz', commands: ['tz', 'hora', 'fecha', 'horario'], category: 'tools',
  description: 'Current time in several countries',
  async run(ctx) {
    const lines = ZONES.map(([label, zone]) => `▢ ${label.padEnd(11)}: ${clock(zone)}`)
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone
    await ctx.reply([
      '```',
      '🌍 WORLD CLOCK',
      '',
      ...lines,
      '```',
      String.fromCharCode(8206).repeat(850),
      `Your time zone:\n • ${local}\n • ${clock(local)}`,
    ].join('\n'))
  },
}

import { num } from '../../lib/util.js'

export default {
  name: 'share', commands: ['location', 'contact'], category: 'general',
  description: 'Send a location pin or a contact card', usage: 'location <lat> <lon> [name] | contact [@user]',
  async run(ctx) {
    if (ctx.command === 'location') {
      const [lat, lon, ...name] = ctx.args
      if (isNaN(lat) || isNaN(lon) || !lat) return ctx.reply(`Usage: ${ctx.config.prefix}location <lat> <lon> [name]`)
      return ctx.reply({ location: { degreesLatitude: +lat, degreesLongitude: +lon, name: name.join(' ') || undefined } })
    }
    const n = ctx.target() ? num(ctx.target()) : ctx.sender
    const vcard = `BEGIN:VCARD\nVERSION:3.0\nFN:+${n}\nTEL;type=CELL;waid=${n}:+${n}\nEND:VCARD`
    await ctx.reply({ contacts: { displayName: `+${n}`, contacts: [{ vcard }] } })
  },
}

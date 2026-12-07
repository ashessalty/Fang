import { num } from './util.js'

// Add a warning in this group; kicks at the group's limit if the bot is admin.
export async function warnUser(ctx, jid) {
  const { db } = ctx.app
  const warns = db.get(ctx.jid, 'warns', {})
  const id = num(jid)
  warns[id] = (warns[id] ?? 0) + 1
  const count = warns[id]
  const max = db.get(ctx.jid, 'maxwarns', 3)
  let kicked = false
  if (count >= max && (await ctx.isBotAdmin())) {
    await ctx.sock.groupParticipantsUpdate(ctx.jid, [jid], 'remove')
    delete warns[id]
    kicked = true
  }
  db.set(ctx.jid, 'warns', warns)
  return { count, max, kicked }
}

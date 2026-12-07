// Temporary email via Guerrilla Mail (the old dropmail.me token is disabled).
const API = 'https://api.guerrillamail.com/ajax.php'
const boxes = new Map() // sender -> { email, sid, seq }

async function api(params) {
  const url = new URL(API)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value))
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

const stripHtml = (s = '') =>
  String(s).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

export default {
  name: 'dropmail', commands: ['dropmail', 'tempmail'], category: 'tools',
  description: 'Temporary email: create a mailbox, read its messages, delete it',
  usage: 'dropmail create|message|delete',
  async run(ctx) {
    const feature = (ctx.args[0] || '').toLowerCase()
    const { prefix } = ctx.config
    if (!['create', 'message', 'delete'].includes(feature)) {
      return ctx.reply(`Usage: ${prefix}dropmail create|message|delete`)
    }

    const key = ctx.sender
    if (feature === 'create') {
      try {
        const data = await api({ f: 'get_email_address' })
        boxes.set(key, { email: data.email_addr, sid: data.sid_token, seq: 0 })
        return ctx.reply(
          `📬 Temporary mailbox created:\n${data.email_addr}\n\n` +
          `${prefix}dropmail message - read it\n${prefix}dropmail delete - remove it\n\n` +
          'It expires after about an hour of inactivity.',
        )
      } catch (err) {
        return ctx.reply(`Could not create the mailbox: ${err?.message ?? err}`)
      }
    }

    const box = boxes.get(key)
    if (!box) return ctx.reply(`You have no mailbox yet. Create one with ${prefix}dropmail create`)

    if (feature === 'delete') {
      boxes.delete(key)
      await api({ f: 'forget_me', sid_token: box.sid }).catch(() => {})
      return ctx.reply('Mailbox deleted.')
    }

    try {
      const list = await api({ f: 'check_email', seq: box.seq, sid_token: box.sid })
      const mails = list.list ?? []
      if (!mails.length) return ctx.reply('No mail yet.')
      box.seq = Number(list.seq) || box.seq + mails.length

      const parts = []
      for (const mail of mails.slice(-5)) {
        const full = await api({ f: 'fetch_email', email_id: mail.mail_id, sid_token: box.sid }).catch(() => null)
        parts.push(`📧 *${mail.mail_subject || '(no subject)'}*\nFrom: ${mail.mail_from}\n\n${stripHtml(full?.mail_body ?? '').slice(0, 800)}`)
      }
      await ctx.reply(parts.join('\n\n────────────\n\n').slice(0, 12_000))
    } catch (err) {
      await ctx.reply(`Could not read the mailbox: ${err?.message ?? err}`)
    }
  },
}

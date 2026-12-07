import { getContentType, downloadMediaMessage, jidNormalizedUser } from 'baileys'
import { num, toJid, unwrap, isViewOnce } from './util.js'

export function buildContext({ sock, m, app }) {
  const { config } = app
  const jid = m.key.remoteJid
  const isStatus = jid === 'status@broadcast'
  const isGroup = jid.endsWith('@g.us')

  // Baileys 7 uses LIDs: the primary JID may be "...@lid" with the phone-number JID in *Alt.
  let senderJid = isGroup || isStatus ? m.key.participant : jid
  if (m.key.fromMe && sock.user?.id) senderJid = jidNormalizedUser(sock.user.id)
  const senderAlt = isGroup || isStatus ? m.key.participantAlt : m.key.remoteJidAlt
  const senderIds = [senderJid, senderAlt].filter(Boolean).map(num)
  const sender = num(senderAlt ?? senderJid ?? '')
  const botIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map(num)

  const message = unwrap(m.message)
  const type = getContentType(message)
  const body = type ? message[type] : undefined
  const text =
    typeof body === 'string' ? body
    : body?.text ?? body?.caption ?? body?.selectedButtonId ??
      body?.singleSelectReply?.selectedRowId ?? body?.selectedId ?? ''
  const ci = body?.contextInfo

  let command = null, args = []
  if (text.startsWith(config.prefix)) {
    const [cmd, ...rest] = text.slice(config.prefix.length).trim().split(/\s+/)
    command = cmd?.toLowerCase() || null
    args = rest
  }

  let quoted = null
  if (ci?.quotedMessage) {
    const raw = ci.quotedMessage
    const inner = unwrap(raw)
    const qtype = getContentType(inner)
    const qbody = qtype ? inner[qtype] : undefined
    quoted = {
      key: { remoteJid: jid, id: ci.stanzaId, participant: ci.participant,
             fromMe: botIds.includes(num(ci.participant)) },
      message: raw, sender: ci.participant, type: qtype, body: qbody,
      text: typeof qbody === 'string' ? qbody : qbody?.text ?? qbody?.caption ?? '',
      viewOnce: isViewOnce(raw) || !!qbody?.viewOnce,
    }
  }

  const mentioned = ci?.mentionedJid ?? []
  const idsOf = (p) => [p.id, p.lid, p.phoneNumber, p.jid].filter(Boolean).map(num)
  const group = async () => (isGroup ? app.getGroup(sock, jid) : null)
  const adminAmong = async (ids) =>
    !!(await group())?.participants.some((p) => p.admin && idsOf(p).some((i) => ids.includes(i)))

  return {
    app, sock, m, jid, isGroup, isStatus, sender, senderJid, senderAlt, text, command, args,
    query: args.join(' '), type, body, quoted, mentioned, pushName: m.pushName,
    config, plugins: app.plugins, log: app.log,
    // global owners only; the linked account itself counts only on the main bot (a sub-bot's
    // account holder must not be able to restart or reconfigure the whole process)
    isOwner: (m.key.fromMe && sock.botId === 'main') || senderIds.some((id) => config.owners.includes(id)),
    senderIds, botId: sock.botId,
    user: () => app.db.user(sender),

    // first @mention, else the quoted author, else a number in the args
    target() {
      if (mentioned[0]) return mentioned[0]
      if (ci?.participant) return ci.participant
      const n = args.find((a) => /^\+?\d{6,}$/.test(a))
      return n ? toJid(n) : null
    },
    group,
    isAdmin: () => adminAmong(senderIds),
    isBotAdmin: () => adminAmong(botIds),

    reply: (content, opts = {}) =>
      sock.sendMessage(jid, typeof content === 'string' ? { text: content } : content, { quoted: m, ...opts }),
    send: (content, opts = {}) =>
      sock.sendMessage(jid, typeof content === 'string' ? { text: content } : content, opts),
    react: (emoji) => sock.sendMessage(jid, { react: { text: emoji, key: m.key } }),
    download: (msg = m) =>
      downloadMediaMessage(msg, 'buffer', {}, { logger: app.log, reuploadRequest: sock.updateMediaMessage }),
  }
}

# Writing plugins

A plugin is a `.js` file anywhere under `plugins/`. It is loaded at startup and hot-reloaded when you save it.

```js
export default {
  name: 'hello',                      // required
  commands: ['hello', 'hi'],           // defaults to [name] when there is a run()
  category: 'fun',                    // groups it in .menu
  description: 'Say hello',
  usage: 'hello [name]',               // shown by .help hello
  ownerOnly: false,                   // only config.owners (and the linked account on the main bot)
  premium: false,                     // only premium users
  groupOnly: false,                   // only in groups
  private: false,                     // only in private chats
  admin: false,                       // only group admins
  botAdmin: false,                    // the bot must be a group admin
  cooldown: 5,                        // seconds, per command and user

  async run(ctx) { await ctx.reply(`Hello ${ctx.pushName}!`) },   // command handler
  async onMessage(ctx) {},            // every incoming message (also non-commands)
  async onStatus(ctx) {},             // every status/story update
  events: {                           // raw Baileys events
    'group-participants.update': async ({ sock, data, app }) => {},
  },
}
```

Rules:

- ESM only (`import` / `export`), never CommonJS.
- English only for comments and user-facing text.
- Respect the style of the rest of the repo.
- Don't add dependencies unless necessary.
- Never re-share view-once media.

## The handler order

For every message: `onStatus` (for statuses) → `mode private` check → banned check → `onMessage` hooks → command lookup → permission checks → cooldown → `run`. Errors inside a plugin are logged and answered with `Something went wrong: ...`, they never crash the bot.

## `ctx`

| Field | Meaning |
|---|---|
| `sock` | the Baileys socket |
| `m` | the raw message (`WAMessage`) |
| `jid` | chat JID (`...@g.us` for groups) |
| `isGroup`, `isStatus` | chat type flags |
| `sender` | phone number when known, otherwise the LID number |
| `senderJid` | primary sender JID (may be a LID) |
| `senderAlt` | the alternate JID (phone number / LID), when present |
| `senderIds` | both sender identities as bare numbers - use this for identity checks |
| `pushName` | the sender's WhatsApp name |
| `text` | message text/caption |
| `command` | the command (without prefix), or `null` |
| `args`, `query` | arguments and the whole argument string |
| `type`, `body` | content type (`imageMessage`...) and its content |
| `quoted` | quoted message: `{ key, message, sender, type, body, text, viewOnce }` or `null` |
| `mentioned` | mentioned JIDs |
| `isOwner` | configured owner, or the linked account on the main bot |
| `botId` | `main` or `sub-<number>` |
| `config`, `plugins`, `log`, `app` | see below |

Helpers:

| Helper | Does |
|---|---|
| `reply(content, opts?)` | sends quoting the message; `content` is text or a Baileys message object |
| `send(content, opts?)` | sends without quoting |
| `react(emoji)` | reacts to the message |
| `download(msg = m)` | downloads media as a Buffer |
| `target()` | first mention, else the quoted author, else a number in the args |
| `user()` | the database record of the sender |
| `group()` | group metadata (cached) |
| `isAdmin()`, `isBotAdmin()` | admin checks for the sender / the bot |

Prefer `ctx.senderIds` over `ctx.sender` when comparing identities: a user can appear as a LID (`...@lid`) or as a phone number depending on the chat.

## `ctx.app`

| Field | Meaning |
|---|---|
| `db` | the JSON database (see below) |
| `store` | bounded message cache (`get(key)`, `set(msg)`, `map`) |
| `groupCache` | TTL cache of group metadata (`get`, `set`, `delete`) |
| `polls` | decrypted poll results |
| `bots` | `id -> controller` for the main bot and the sub-bots |
| `getGroup(sock, jid)` | group metadata, cached |
| `plugins` | the plugin manager |
| `config`, `log`, `startedAt` | configuration, pino logger, startup timestamp |
| `currentProxy` | active proxy URL |
| `panel` | web panel state (`qr`, `pairing`, `server`) when started with `--server` |

### Database

```js
const { db } = ctx.app
db.get(jid, 'welcome', false)      // per-chat setting
db.set(jid, 'welcome', true)
db.getGlobal('mode', 'public')     // bot-wide setting
db.setGlobal('mode', 'private')
db.user('54911...')               // per-user record (filled with the default template)
db.data                          // the whole raw object
db.save()                        // debounced write (500 ms), usually not needed: set() saves
```

Per-user records are keyed by number (or LID when that is all that is known) and start with the template from `constants.js` (`coins`, `bank`, `xp`, RPG inventory...).

## Events

`events` receives any Baileys event name, with the event payload and the socket:

```js
events: {
  'messages.update': async ({ sock, data, app }) => {},
  'group-participants.update': async ({ sock, data, app }) => {},
  'connection.update': async ({ data, app }) => {},
  'call': async ({ sock, data }) => {},
}
```

`data` is exactly what Baileys emits for that event (an array for most). `creds.update` is not forwarded.

## Examples

Auto-reply in every private chat:

```js
export default {
  name: 'echo',
  async onMessage(ctx) {
    if (ctx.isGroup || ctx.command || ctx.m.key.fromMe) return
    await ctx.reply(ctx.text)
  },
}
```

A command with an argument and a cooldown:

```js
export default {
  name: 'roll', commands: ['roll', 'dado'], cooldown: 3,
  description: 'Roll a die', usage: 'roll [sides]',
  async run(ctx) {
    const sides = Number(ctx.args[0]) || 6
    await ctx.reply(`🎲 ${Math.floor(Math.random() * sides) + 1}`)
  },
}
```

Saving replied media:

```js
export default {
  name: 'grab', commands: ['grab'], category: 'media',
  async run(ctx) {
    if (!ctx.quoted) return ctx.reply('Reply to a media message.')
    const buffer = await ctx.download(ctx.quoted)
    await ctx.reply({ image: buffer, caption: 'saved' })
  },
}
```

## Testing

Run `npm test` (the suite in `test/`) and `npm run lint` before opening a PR. A quick way to exercise a plugin without WhatsApp: import it and call `run()` with a mock ctx - see `test/help.test.js` for an example.

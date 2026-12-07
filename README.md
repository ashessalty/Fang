# FANG

A plugin-based WhatsApp bot on Baileys 7.1 (`@whiskeysockets/baileys`), Node 26.

    npm install
    # edit config.js (owners), then:
    npm start                         # scan the QR
    PAIRING_NUMBER=447... npm start   # or use a pairing code

`index.js` is a launcher that restarts `main.js` if it crashes. `lib/bot.js` owns each WhatsApp connection (the main bot and any sub-bots) and routes every Baileys event to the plugins.

## Optional tools

| Feature | Needs |
|---|---|
| stickers, `tomp3`, `tovn`, audio effects | `ffmpeg` in PATH |
| `dl`, `mp3`, `play` | `yt-dlp` (and ffmpeg) in PATH |
| `ai`, `autoai` | `AI_API_KEY` (see config.js: Anthropic by default, or any OpenAI-compatible API) |

## Network and proxies

Everything (the WhatsApp websocket, media transfers, downloads, AI and API calls) goes through one proxy layer.

    PROXY_URL=socks5://user:pass@host:1080 npm start
    PROXY_URL=http://a:3128,socks5://b:1080 npm start   # pool: rotates after 3 failed reconnects
    WA_WS_URL=wss://my-relay.example/ws/chat npm start  # custom websocket endpoint

Supported schemes: `http`, `https`, `socks4`, `socks5`, `socks5h`. The owner can switch live with `.setproxy <url|off|default>` and check the route and public IP with `.net`.

## Auto status viewer

`.autostatus on` views contacts' statuses with a random pause between each. Add `.statusreact on` to react (random emoji, change with `.statusemoji 💚 🔥`). Use `.statusfilter allow 4470...` to only view certain people, `.statusfilter block ...` to skip some, `.statusfilter clear` to reset. Statuses that arrived while the bot was offline are viewed on reconnect.

## Writing a plugin

Drop a `.js` file anywhere under `plugins/`. It hot-reloads on save.

    export default {
      name: 'hello',
      commands: ['hello', 'hi'],      // defaults to [name]
      category: 'fun', description: 'Say hello', usage: 'hello [name]',
      ownerOnly: false, premium: false, groupOnly: false, private: false,
      admin: false, botAdmin: false, cooldown: 5,   // cooldown is per command and user
      async run(ctx) { await ctx.reply(`Hello ${ctx.pushName}!`) },
      async onMessage(ctx) {},        // every message
      async onStatus(ctx) {},        // every status/story
      events: { 'group-participants.update': async ({ sock, data, app }) => {} },  // any Baileys event
    }

`ctx`: `sock, m, jid, isGroup, sender, senderJid, senderIds, text, command, args, query, type, body, quoted, mentioned, isOwner, botId, app`
and helpers `reply, send, react, download, target(), user(), group(), isAdmin(), isBotAdmin()`.
`ctx.app` holds `db` (chat/global/user data), `store` (message cache), `groupCache`, `bots`, `getGroup()`.

## Notes

- `isOwner` means the numbers in `config.owners`. The linked account itself also counts on the main bot only, so a sub-bot's account holder can't restart or reconfigure the process.
- View-once media is never re-shared (`save`) or re-posted (`antidelete`).
- Reminders, economy, warnings and settings live in `data/db.json`; `.backup` sends it to you.

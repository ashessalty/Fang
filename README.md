<p align="center">
 <img width="180px" src="assets/fanglogo.jpg" align="center"/>
 <h2 align="center">Fang</h2>
 <p align="center">v2.0 · Baileys 7.1 · Node 26</p>
 <p align="center">An automated WhatsApp chatbot built on Node.js with plugins, many functions and customizations.</p>
</p>

<p align="center">
  <a href="https://github.com/ashessalty/Fang/graphs/contributors">
    <img alt="GitHub Contributors" src="https://img.shields.io/github/contributors/ashessalty/Fang?style=for-the-badge" />
  </a>
  <a href="https://github.com/ashessalty/Fang/issues">
    <img alt="GitHub Issues" src="https://img.shields.io/github/issues/ashessalty/Fang?style=for-the-badge" />
  </a>
  <a href="https://github.com/ashessalty/Fang/pulls">
    <img alt="GitHub Pull Requests" src="https://img.shields.io/github/issues-pr/ashessalty/Fang?style=for-the-badge" />
  </a>
  <a href="https://github.com/ashessalty/Fang/commits">
    <img alt="GitHub Commits" src="https://img.shields.io/github/commit-activity/m/ashessalty/Fang?style=for-the-badge" />
  </a>
  <a href="https://github.com/ashessalty/Fang">
    <img alt="GitHub Stars" src="https://img.shields.io/github/stars/ashessalty/Fang?style=for-the-badge" />
  </a>
  <a href="https://github.com/ashessalty/Fang/fork">
    <img alt="GitHub Forks" src="https://img.shields.io/github/forks/ashessalty/Fang?style=for-the-badge" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/ashessalty/Fang/issues/new?assignees=&labels=Bug">Report a bug</a>
  ·
  <a href="https://github.com/ashessalty/Fang/issues/new?assignees=&labels=Enhancement">Request a feature</a>
</p>

> [!IMPORTANT]
> Fang is **not affiliated with, endorsed by or associated with WhatsApp** in any way. WhatsApp is a registered subsidiary of Meta Platforms Inc. This bot is an independent development with no official relationship with the company.

## Install and run

    npm install
    # edit config.js (owners), then:
    npm start                         # scan the QR
    PAIRING_NUMBER=447... npm start   # or use a pairing code

`index.js` is a launcher that restarts `main.js` if it crashes. `lib/bot.js` owns each WhatsApp connection (the main bot and any sub-bots) and routes every Baileys event to the plugins.

Platform guides: [Linux](docs/linux.md) · [macOS](docs/macos.md) · [Windows](docs/windows.md) · [Termux](docs/termux.md) · [Deploying](docs/deploy.md)

### Optional tools

| Feature | Needs |
|---|---|
| stickers, `tomp3`, `tovn`, audio effects | `ffmpeg` in PATH |
| `dl`, `mp3`, `play` | `yt-dlp` (and ffmpeg) in PATH |
| `ai`, `autoai` | `AI_API_KEY` (see config.js: Anthropic by default, or any OpenAI-compatible API) |

### Web panel

    node . --server            # dashboard on http://localhost:3000
    PORT=8080 node . --server  # or another port

A small dependency-free dashboard shows the connection status and the QR / pairing code, so a headless deploy can be linked from the browser. The password comes from `WEB_PASSWORD`, or is generated once and saved in `data/panel-password.txt`. The Docker image and the Procfile already start with `--server`.

## Pair site (session IDs)

    node . --site                  # pair site on http://localhost:3001
    SITE_PORT=8081 node .          # or another port (with or without --server)

A public page where anyone can link a WhatsApp number: type the number → the site connects and shows a **pairing code** (QR as a fallback) → once the device is linked, the site **messages the session ID to that number on WhatsApp** (the page only offers manual collection if delivery fails): one string containing the whole session (credentials + signal keys). Hand it to Fang where it will run:

    FANG_SESSION_ID=FANG1... npm start    # fresh install with no session yet
    # or live, from WhatsApp as the owner:  .sessionid FANG1...

On a host (Fly, Render, Railway, Docker, a VPS) put the ID in the platform's secrets/env as `FANG_SESSION_ID` and the bot connects on startup — no QR scan, no pairing at deploy time. `.sessionid` replaces the current session (the old one is kept in `session.bak`) and restarts the bot.

Set `SITE_KEY` to encrypt every issued ID (AES-256-GCM): a leaked ID is then useless without the key, and the importing instance needs it as `FANG_SESSION_KEY`. Without `SITE_KEY` the ID is plain — treat it like a password. The site rate-limits per IP, caps concurrent connections (`SITE_MAX_CONNS`, default 8) and deletes unlinked session folders after `SITE_TTL_MS` (default 10 min). Sent or issued folders are deleted immediately, so a session ID never conflicts with the site.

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

Full reference: [docs/plugins.md](docs/plugins.md).

## Development

    npm run check    # parse every JS file
    npm run lint     # ESLint
    npm test         # node:test suite (test/)

## Deploy

Fang runs on Heroku, Render, Railway, Fly.io, DigitalOcean, Koyeb, Replit, Glitch, Pterodactyl-style panels, any VPS and any Docker host. Per-platform instructions: [docs/deploy.md](docs/deploy.md).

[![Deploy to Render](https://binbashbanana.github.io/deploy-buttons/buttons/remade/render.svg)](https://dashboard.render.com/blueprint/new?repo=https://github.com/ashessalty/Fang)
[![Run on Repl.it](https://binbashbanana.github.io/deploy-buttons/buttons/remade/replit.svg)](https://repl.it/github/ashessalty/Fang)
[![Deploy to Koyeb](https://binbashbanana.github.io/deploy-buttons/buttons/remade/koyeb.svg)](https://app.koyeb.com/deploy?type=git&name=fang&repository=https://github.com/ashessalty/Fang)
[![Deploy to Glitch](https://binbashbanana.github.io/deploy-buttons/buttons/remade/glitch.svg)](https://glitch.com/edit/#!/import/github/ashessalty/Fang)

## Support

If Fang is useful to you, you can buy me a coffee:

<p align="center">
  <a href="https://www.buymeacoffee.com/midknightmantra">
    <img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-midknightmantra-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Buy Me a Coffee" />
  </a>
</p>

## Notes

- `isOwner` means the numbers in `config.owners`. The linked account itself also counts on the main bot only, so a sub-bot's account holder can't restart or reconfigure the process.
- View-once media is never re-shared (`save`) or re-posted (`antidelete`).
- Reminders, economy, warnings and settings live in `data/db.json`; `.backup` sends it to you.

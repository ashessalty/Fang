# Fang

An AI agent for WhatsApp and beyond. Built in Node.js on top of Baileys.

## Status

Early but complete core: WhatsApp socket, pairing (QR or 8-digit code), a plugin
engine with 300+ commands, an AI agent on the Pi SDK, memory, personas, budgets,
scheduling, a terminal interface and a web panel.

## Stack

- Node.js (ESM) - [Baileys](https://github.com/WhiskeySockets/Baileys) for WhatsApp
- [Pi](https://pi.dev) SDK: `@earendil-works/pi-ai`, `pi-agent-core`, `pi-tui`
- `node:sqlite` for agent storage, lowdb for plugin data
- express + socket.io (web panel), jimp / fluent-ffmpeg / wa-sticker-formatter (media)

## Install

```bash
npm run setup      # or: powershell -File install.ps1 / bash install.sh
cp .env.example .env
```

Works on Windows, Linux and macOS (Node 22+).

## Usage

```bash
npm start          # connect to WhatsApp
npm run qr         # pair with a QR code
npm run code       # pair with a text code
npm run tui        # terminal interface
npm run check      # syntax check
npm run test:core  # core tests
```

## Configuration

See `.env.example`. Highlights:

| Variable | Default | Purpose |
| --- | --- | --- |
| `FANG_OWNERS` | - | Comma-separated owner numbers (E.164) |
| `FANG_AI_PROVIDER` | `openrouter` | AI provider (`openrouter`, `openai`, `anthropic`...) |
| `FANG_AI_MODEL` | auto | Model id; auto-picked from the provider catalog when empty |
| `OPENROUTER_API_KEY` | - | Provider key (or the matching key for another provider) |
| `FANG_PERMISSION_MODE` | `ask` | Tool permissions: `full`, `ask` or `plan` |
| `FANG_BUDGET_USER` | `50000` | Daily tokens per user |
| `FANG_AUTO_VIEW_STATUS` | `true` | Auto-view status updates |
| `FANG_TELEGRAM_TOKEN` / `FANG_DISCORD_TOKEN` | - | Enable extra channels |

## Layout

```
index.js            supervisor (pairing flow, restart on crash)
main.js             WhatsApp connection, handler and plugin loading
handler.js          command dispatch, permissions, group events
server.js           web panel (express + socket.io)
tui.js              terminal interface entry
config.js           global configuration
constants.js        default user / chat / bot settings
plugins/            commands, grouped by category (hot-reloaded)
  fang/ system/ menu/ group/ owner/ games/ downloaders/ search/
  sticker/ converter/ maker/ tools/ info/ random/ nsfw/ ai/
  mipilot/ misc/
src/
  ai/               agent, tools, providers, sub-agents
  core/             sqlite storage, roles, memory, persona, budget, scheduler, pairing
  channels/         Telegram and Discord adapters
  libraries/        WhatsApp socket wrapper, serializer, auth, converters
  security/         permission policy
  tui/              terminal interface (pi-tui)
  languages/        translations
docs/               blueprint and design notes
scripts/            install, check and test scripts
config/soul/        persona markdown files
```

More detail in [`docs/BLUEPRINT.md`](docs/BLUEPRINT.md).

## License

GPL-3.0-or-later. Portions adapted from TheMystic-Bot-MD (c) BrunoSobrino, GPL-3.0.

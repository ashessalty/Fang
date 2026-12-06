# Fang

An AI agent for WhatsApp and beyond. Built in Node.js on top of Baileys.

## Status

Core is assembled: WhatsApp socket, auth (single-file or multi-file), pairing
(QR or 8-digit code), plugin engine with hot reload, command handler, 298
plugins, and the language packs.

## Stack

- Node.js (ESM)
- Baileys (WhatsApp socket)
- pino (logging)
- express + socket.io (panel / pairing UI)
- lowdb / mongoose (storage)
- jimp, fluent-ffmpeg, wa-sticker-formatter (media)

## Usage

```bash
npm install
cp .env.example .env   # optional, see below
npm start              # connect
npm run qr             # pair with QR code
npm run code           # pair with phone number code
```

Configuration lives in `.env` (see `.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `FANG_AUTH_FILE` | `FangSession` | Auth folder name |
| `FANG_PHONE_NUMBER` | - | Pre-fill the pairing number |
| `FANG_OWNERS` | - | Comma-separated owner numbers |
| `FANG_MODS` | - | Comma-separated moderator numbers |
| `FANG_LANGUAGE` | `en` | Default language |
| `FANG_BUTTONS` | `true` | Interactive messages |
| `FANG_AUTO_VIEW_STATUS` | `true` | Auto-view WhatsApp statuses |
| `PORT` | `3000` | Web panel port |

## Layout

```
index.js            supervisor (pairing flow, restart on crash)
main.js             WhatsApp connection, handler and plugin loading
handler.js          command dispatch, permissions, group events
config.js           global configuration
constants.js        default user / chat / bot settings
plugins/            commands and capabilities (hot-reloaded)
src/libraries/      internal libraries (socket wrapper, serializer, auth...)
src/languages/      translation files
```

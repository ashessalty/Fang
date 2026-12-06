# Fang plugins

Every `.js` file under this folder is loaded recursively on startup and hot-reloaded when it changes.
The plugin key is its relative path (e.g. `games/game-ttt.js`); `m.plugin` holds the basename.

## Layout

| Folder | Contents |
| --- | --- |
| `fang/` | Fang's own plugins (AI chat, pairing, reminders, memory, usage) |
| `system/` | Core hooks (`_antilink`, `_autoviewstatus`, language, roles, command management...) |
| `menu/` | Menu commands |
| `group/` | Group administration |
| `owner/` | Owner-only commands |
| `games/` | Games and RPG |
| `downloaders/` | Media downloaders |
| `search/` | Search commands |
| `sticker/` | Sticker makers |
| `converter/` | Media converters |
| `maker/` | Image/text card makers |
| `tools/` | Utilities |
| `info/` | Bot information |
| `random/` | Random images/quotes |
| `nsfw/` | NSFW commands |
| `ai/` | AI image/audio commands |
| `mipilot/` | Sub-bot management |
| `misc/` | Everything else |

## Writing a plugin

A plugin can be a plain function or an object with extra hooks:

```js
export const command = ['ping', 'pong'];
export const tags = ['general'];

export async function before(m, { isOwner }) {
  // return true to stop this plugin
}

export default async function (m, { conn, args, text, usedPrefix, command }) {
  await conn.sendMessage(m.chat, { text: 'pong' }, { quoted: m });
}

export async function after(m, extra) {}
```

Supported fields: `command` (string, array or RegExp), `customPrefix`, `tags`, `disabled`,
`all`, `before`, `after`, `fail`, permission flags (`rowner`, `owner`, `mods`, `premium`, `group`,
`admin`, `botAdmin`, `private`, `register`), and `limit`, `level`, `exp`.

`m` is the serialized message (`m.chat`, `m.sender`, `m.text`, `m.mtype`, `m.isGroup`, `m.quoted`...).
`conn` is the live Baileys socket with Fang's extra helpers.

# Fang plugins

Every `.js` file in this folder is loaded automatically on startup and hot-reloaded when it changes.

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

Supported plugin fields: `command` (string, array or RegExp), `customPrefix`, `tags`, `disabled`,
`all`, `before`, `after`, `fail`, permission flags (`rowner`, `owner`, `mods`, `premium`, `group`,
`admin`, `botAdmin`, `private`, `register`), and `limit`, `level`, `exp`.

`m` is the serialized message (`m.chat`, `m.sender`, `m.text`, `m.mtype`, `m.isGroup`, `m.quoted`...).
`conn` is the live Baileys socket (with Fang's extra helpers).

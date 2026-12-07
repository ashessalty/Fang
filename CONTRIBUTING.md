# Contributing to Fang

Thanks for your interest in contributing to **Fang**! The project is kept alive by its contributors, so your help matters.

## Project status

> Fang is the 2.0 rewrite: a lean core (`lib/`) with an object-style plugin API. The old Mystic-derived code is no longer part of the tree. Before starting a big contribution, check the [open issues](https://github.com/ashessalty/Fang/issues) so we can coordinate.

## Ways to contribute

### Report a bug

1. Check first whether it was already reported in the [issues](https://github.com/ashessalty/Fang/issues).
2. Open an issue with the `Bug` label: [report a bug](https://github.com/ashessalty/Fang/issues/new?assignees=&labels=Bug).
3. Include: steps to reproduce, expected behavior, actual behavior, and logs/screenshots when possible.

### Request a feature

Use the [feature request](https://github.com/ashessalty/Fang/issues/new?assignees=&labels=Enhancement) link and describe clearly what the bot should do and why.

### Contribute code (pull requests)

1. **Fork** the repository and clone your fork locally.
2. Add the original repository as `upstream`:

   ```bash
   git remote add upstream https://github.com/ashessalty/Fang.git
   ```

3. Create a descriptive branch from an updated `master`:

   ```bash
   git fetch upstream
   git checkout -b fix/name-of-fix upstream/master
   ```

   Branch conventions:
   - `fix/description` - bug fixes
   - `feature/description` - new functionality
   - `docs/description` - documentation
   - `refactor/description` - refactoring

4. Keep changes small and focused. **One commit = one logical change.**
5. Check your work: `npm run check` parses every JS file, `npm run lint` runs ESLint and `npm test` runs the test suite.
6. **Push** the branch to your fork and open a **pull request** against `master`.
7. In the PR description: what changed, why, how to test it, and reference the issue with `Fixes #N`.

## Commit conventions

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<optional scope>): <short description>
```

| Type | Use |
| --- | --- |
| `feat` | New functionality |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `refactor` | Refactor without fix or feat |
| `chore` | Maintenance |
| `ci` | CI/CD changes |

Examples:

```bash
git commit -m "fix: register play/play2 command"
git commit -m "docs: add local setup instructions to README"
git commit -m "feat(downloader): add support for a new platform"
```

## Project structure

```
├── lib/              # core: bot connection, plugins, context, db, store, media, ai...
├── plugins/          # commands (object API), grouped in folders
├── src/libraries/    # loadenv.js, wa-version.js
├── test/             # node:test suite
├── scripts/check.js  # syntax check for every JS file
├── config.js         # 2.0 configuration object
├── main.js           # entry: shared app state, plugin manager, bot connections
├── index.js          # launcher: restarts main.js if it crashes
└── package.json
```

Plugins can live in any subfolder under `plugins/` - the loader is recursive and hot-reloads on save. The full reference is in [docs/plugins.md](docs/plugins.md).

## Writing a plugin

A plugin default-exports an object:

```js
export default {
  name: 'hello',
  commands: ['hello', 'hi'],       // defaults to [name]
  category: 'fun', description: 'Say hello', usage: 'hello [name]',
  ownerOnly: false, premium: false, groupOnly: false, private: false,
  admin: false, botAdmin: false, cooldown: 5,   // cooldown is per command and user
  async run(ctx) {
    await ctx.reply(`Hello ${ctx.pushName}!`)
  },
  async onMessage(ctx) {},        // every message
  async onStatus(ctx) {},        // every status/story
  events: { 'group-participants.update': async ({ sock, data, app }) => {} },  // any Baileys event
}
```

`ctx` carries `sock, m, jid, isGroup, sender, senderJid, senderIds, text, command, args, query, type, body, quoted, mentioned, isOwner, botId, app` plus helpers `reply, send, react, download, target(), user(), group(), isAdmin(), isBotAdmin()`.
`ctx.app` holds `db`, `store`, `groupCache`, `bots` and `getGroup()`.

Plugin rules:

- Use ESM (`import`/`export`), never CommonJS.
- English only for comments and user-facing text.
- Respect the style of the rest of the repo.
- Don't add new dependencies unless necessary; the project keeps its dependency list deliberately small.
- Do not re-share view-once media.

## Running the project locally

See the [Install and run](README.md#install-and-run) section of the README.

## Final checklist before opening your PR

- [ ] The change is small and focused
- [ ] `npm run check` passes
- [ ] `npm run lint` and `npm test` pass
- [ ] The commit follows the conventional format
- [ ] The branch is up to date with `upstream/master`
- [ ] The PR description explains what, why and how to test

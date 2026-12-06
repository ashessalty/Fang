# Contributing to Fang

Fang is a WhatsApp-first AI agent built on the Pi SDK packages
(`@earendil-works/pi-ai` and `@earendil-works/pi-agent-core`).

## Setup

```bash
npm run setup      # installs dependencies and creates .env
cp .env.example .env
```

Add at least one provider key to `.env` (for example `OPENROUTER_API_KEY`).

## Before you open a PR

```bash
npm run check      # syntax check every JS file
npm run test:core  # core module tests (roles, memory, budget, pairing, scheduler)
```

CI runs `npm run check` on Windows, Linux and macOS with Node 22 and 24.

## Conventions

- ESM only (`import` / `export`), 2-space indentation, single quotes.
- Entry points stay at the repository root (`index.js`, `main.js`, `server.js`, `tui.js`).
- Shared code goes under `src/`:
  - `src/ai/` - agent, tools, providers, sub-agents
  - `src/core/` - storage, roles, memory, persona, budgets, scheduler, pairing
  - `src/channels/` - Telegram / Discord adapters
  - `src/libraries/` - WhatsApp socket wrapper and helpers
  - `src/security/` - permissions
  - `src/tui/` - terminal interface
- Plugins live under `plugins/<category>/` and are hot-reloaded. See `plugins/README.md`.
- Never commit secrets, session files, `auth.json` or `database.json` (they are gitignored).

## License

By contributing you agree that your work is licensed under GPL-3.0-or-later, the license of this project.
Ported code keeps its original attribution comment at the top of the file.

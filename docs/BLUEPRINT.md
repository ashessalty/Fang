# Fang Blueprint (reconciled)

The original blueprint proposed a separate gateway process driving the Pi CLI
over RPC, with Fang's features split into Pi extensions. Fang instead uses the
Pi **SDK** packages directly (`pi-ai` + `pi-agent-core`), so Fang *is* the host
and the extension boundary disappears.

## Architecture as built

```
WhatsApp (Baileys) ──► main.js / handler.js
                         │  dot-command plugins (no LLM)
                         │  roles + permissions
                         ▼
                   pi-agent-core Agent  (one per chat)
                     ├─ pi-ai Models (OpenRouter, Anthropic, ...)
                     ├─ tool registry  (web search, codemode, memory...)
                     ├─ permissions     full | ask | plan
                     └─ core modules    memory, persona, budget
                         │
                         ▼
                   reply back through Baileys
```

## Blueprint → Fang mapping

| Blueprint | Implemented as |
| --- | --- |
| `fang-core` types/config/db/roles | `src/core/` (`db.js`, `roles.js`, `memory.js`, `persona.js`, `budget.js`) |
| `fang-gateway` | `main.js` + `handler.js` + `index.js` supervisor |
| `fang-guard` (Pi extension) | `src/security/permissions.js` + `agent.beforeToolCall` |
| `fang-memory` (Pi extension) | `src/core/memory.js` + `save_memory` / `search_memory` agent tools |
| `fang-persona` (Pi extension) | `src/core/persona.js` + `config/soul/*.md` |
| `fang-tools` (Pi extension) | `src/ai/tools.js`, `src/ai/community-extensions.js` |
| `fang-skills` | plugin + prompt files (future) |
| SQLite `fang.db` | `src/core/db.js` (`node:sqlite`, same schema) |
| Web panel | `server.js` (express + socket.io) |
| Terminal UI | `src/tui/` (pi-tui) |

## Open questions from the blueprint, resolved

1. **Pi RPC/SDK for headless prompting** - not needed; `pi-agent-core` drives the loop in-process (`Agent.prompt`).
2. **Tool allow-list per session** - yes, by construction: each `Agent` gets exactly the tools we give it (`agent.state.tools`).
3. **Extension hooks for system prompt / tool blocking** - not needed; we compose the system prompt (`composeSystemPrompt`) and gate tools (`beforeToolCall` → permissions).
4. **Token usage in the event stream** - available on assistant messages (`usage.input` / `usage.output` / `usage.cost`); budget falls back to a length estimate.
5. **Baileys vs WhatsApp Business API** - Baileys for personal use (current); a Business API adapter is a `Channel`-style swap if needed.
6. **Who uses it** - role model covers both: owners get full tools, members a restricted set, strangers chat only.

## Security model (implemented)

- Roles come from config/database (`src/core/roles.js`), never from message text.
- Every tool call passes the permission policy (`full` / `ask` / `plan`); without an approver, `ask` denies mutating tools.
- Non-owner text is wrapped in an untrusted-context header before reaching the model.
- Memory is scoped: personal facts never surface in groups; secrets are scrubbed.
- Budgets limit tokens per user, chat and day.

## Still open

- Pairing flow for unknown DMs (`.pair <code>`), admin/moderation commands.
- Scheduler (`.remind`, cron tasks) - schema is in place, runner pending.
- Telegram / Discord channels.
- Sub-agent delegation wired from `pi-subagents`.

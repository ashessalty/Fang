# Changelog

All notable changes to Fang are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org/).

## [Unreleased]

### Added
- WhatsApp service on Baileys: pairing by QR or 8-digit code, reconnect handling, single-file or folder sessions.
- Supervisor process with crash restart, reset/uptime IPC, and pairing prompts.
- Plugin engine with recursive folders and hot reload; 300+ ported plugins (games, downloaders, stickers, tools, group and owner commands).
- Command handler: roles, permissions flags, XP/limits, stats, anti-delete, anti-call, welcome/goodbye.
- AI core on pi-ai + pi-agent-core: per-chat agents, persisted history, OpenRouter default with dynamic model selection.
- Agent tools: web search, codemode sandbox, memory save/search, sub-agent delegation.
- Permission system with `full`, `ask` and `plan` modes.
- Core modules on `node:sqlite`: users/roles, pairings, memories with FTS5, token budgets, schedules.
- Persona files (`config/soul/*.md`).
- Terminal interface on pi-tui: AI chat, shell commands, `/login`, `/logout`, `/permission`, provider auth.
- Web panel on express + socket.io with live status and QR pairing.
- Extra channels: Telegram (HTTP API) and Discord (lazy discord.js).
- Install scripts for Windows, Linux and macOS; CI matrix on all three systems.

### Fixed
- Multiple ported bugs from the source projects (undeclared variables, unguarded buffers, broken event payloads, duplicated listeners).

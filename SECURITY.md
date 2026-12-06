# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security problems.
Report them privately through GitHub's "Report a vulnerability" (Security tab)
or by contacting the maintainer at https://github.com/ashessalty.

Include steps to reproduce, the affected file or command, and the impact.

## Scope

Fang runs an AI agent with tools (shell, code execution, web access, memory).
The permission system (`src/security/permissions.js`, modes `full` / `ask` / `plan`)
is the main guard. Reports about ways to bypass it are especially welcome.

Known, by-design risks:

- The default WhatsApp connection uses an unofficial library (Baileys).
  WhatsApp may ban the account; use a spare number.
- Third-party plugins and Pi extensions execute with the OS permissions of
  the process. Review their source before enabling them.
- `ask` mode without an approver (e.g. on WhatsApp) blocks mutating tools by design.

Keep the process running as a non-root user, and keep `auth.json`, `.env` and
the WhatsApp session directory private (mode 600).

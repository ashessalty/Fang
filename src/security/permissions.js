// Tool permission system for Fang's agent.
//
// Modes (FANG_PERMISSION_MODE):
//   full - every tool runs
//   ask  - mutating tools need approval (default); read-only tools always run
//   plan - read-only agent: mutating tools are blocked
//
// In the terminal UI an approval prompt is shown. Without an approver
// (e.g. messages coming from WhatsApp), "ask" blocks mutating tools.
const READ_ONLY = new Set(['web_search']);
const MODES = ['full', 'ask', 'plan'];

let mode = MODES.includes(process.env.FANG_PERMISSION_MODE)
  ? process.env.FANG_PERMISSION_MODE
  : 'ask';
let approver = null;

export function getPermissionMode() {
  return mode;
}

export function setPermissionMode(next) {
  const value = String(next || '').toLowerCase();
  if (!MODES.includes(value)) {
    throw new Error(`Unknown permission mode: ${next} (use ${MODES.join(', ')})`);
  }
  mode = value;
  return mode;
}

export function isReadOnlyTool(toolName) {
  return READ_ONLY.has(toolName);
}

// fn({ toolName, args, context }) => Promise<boolean>
export function setApprover(fn) {
  approver = fn;
}

export async function checkPermission(toolName, args, context = {}) {
  if (mode === 'full') return { allowed: true };

  if (mode === 'plan') {
    return isReadOnlyTool(toolName)
      ? { allowed: true }
      : { allowed: false, reason: `plan mode: ${toolName} is disabled` };
  }

  // ask
  if (isReadOnlyTool(toolName)) return { allowed: true };
  if (!approver) {
    return { allowed: false, reason: `no approver available for ${toolName}` };
  }

  const approved = await approver({ toolName, args, context });
  return approved
    ? { allowed: true }
    : { allowed: false, reason: `the user denied ${toolName}` };
}

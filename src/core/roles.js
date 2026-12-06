// Roles: owner > admin > member > stranger.
// Roles are decided here from config/database, never from message text.
import { getDb } from './db.js';

export const ROLES = ['stranger', 'member', 'admin', 'owner'];
const RANK = Object.fromEntries(ROLES.map((role, index) => [role, index]));

export function roleRank(role) {
  return RANK[role] ?? 0;
}

export function hasRole(role, minimum) {
  return roleRank(role) >= roleRank(minimum);
}

export function normalizeNumber(id = '') {
  return String(id).split('@')[0].replace(/[^0-9]/g, '');
}

function isConfiguredOwner(id) {
  const number = normalizeNumber(id);
  if (!number) return false;
  return (global.owner || []).some(([ownerNumber]) => normalizeNumber(ownerNumber) === number);
}

export function getUserRole(id) {
  if (isConfiguredOwner(id)) return 'owner';
  const row = getDb().prepare('SELECT role FROM users WHERE id = ?').get(id);
  return row?.role && ROLES.includes(row.role) ? row.role : 'stranger';
}

export function setUserRole(id, role) {
  if (!ROLES.includes(role)) throw new Error(`Unknown role: ${role}`);
  getDb()
    .prepare(
      `INSERT INTO users (id, role) VALUES (?, ?)
       ON CONFLICT(id) DO UPDATE SET role = excluded.role`,
    )
    .run(id, role);
  return role;
}

export function ensureUser(id, displayName = '') {
  getDb()
    .prepare(
      `INSERT INTO users (id, display_name) VALUES (?, ?)
       ON CONFLICT(id) DO UPDATE SET display_name = COALESCE(NULLIF(excluded.display_name, ''), users.display_name)`,
    )
    .run(id, displayName);
  return getUserRole(id);
}

export function isPaired(id) {
  const row = getDb().prepare('SELECT paired_at FROM users WHERE id = ?').get(id);
  return !!row?.paired_at;
}

export function markPaired(id) {
  getDb()
    .prepare(
      `INSERT INTO users (id, paired_at) VALUES (?, ?)
       ON CONFLICT(id) DO UPDATE SET paired_at = excluded.paired_at`,
    )
    .run(id, Date.now());
}

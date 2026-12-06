// Fang memory: durable facts per user and per chat, with FTS search.
//
// Privacy rules (from the blueprint):
// - personal facts never surface in groups
// - secrets are scrubbed before saving
// - near-duplicates update the existing fact instead of piling up
import { getDb } from './db.js';

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{10,}/g,
  /ghp_[A-Za-z0-9]{20,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /xox[abp]-[A-Za-z0-9-]{10,}/g,
  /\bBearer\s+[A-Za-z0-9._-]{10,}/gi,
  /\b\d{13,19}\b/g,
];

export function scrubSecrets(text) {
  let result = String(text);
  for (const pattern of SECRET_PATTERNS) result = result.replace(pattern, '[redacted]');
  return result;
}

const words = (text) => new Set(String(text).toLowerCase().match(/[a-z0-9]+/g) || []);

function similarity(a, b) {
  const left = words(a);
  const right = words(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / (left.size + right.size - shared);
}

const VALID_SCOPES = new Set(['user', 'chat']);
const VALID_TYPES = new Set(['preference', 'fact', 'goal', 'decision', 'episode']);

export function saveMemory({
  scope,
  scopeId,
  type = 'fact',
  text,
  confidence = 0.7,
}) {
  if (!VALID_SCOPES.has(scope)) throw new Error(`Invalid memory scope: ${scope}`);
  if (!scopeId) throw new Error('Memory scope id is required');
  const clean = scrubSecrets(String(text || '')).trim().slice(0, 500);
  if (!clean) return null;

  const db = getDb();
  const existing = db
    .prepare('SELECT id, text, confidence FROM memories WHERE scope = ? AND scope_id = ?')
    .all(scope, scopeId);

  const duplicate = existing.find((row) => similarity(row.text, clean) >= 0.6);
  if (duplicate) {
    db.prepare('UPDATE memories SET text = ?, confidence = ?, created_at = ? WHERE id = ?').run(
      clean,
      Math.max(duplicate.confidence, confidence),
      Date.now(),
      duplicate.id,
    );
    return { id: duplicate.id, updated: true };
  }

  const info = db
    .prepare(
      'INSERT INTO memories (scope, scope_id, type, text, confidence, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(scope, scopeId, VALID_TYPES.has(type) ? type : 'fact', clean, confidence, Date.now());
  return { id: Number(info.lastInsertRowid), updated: false };
}

function ftsQuery(text) {
  return String(text)
    .split(/\s+/)
    .map((term) => term.replace(/["*():^-]/g, '').trim())
    .filter(Boolean)
    .map((term) => `"${term}"`)
    .join(' OR ');
}

export function searchMemory(query, { scope, scopeId, limit = 8 } = {}) {
  const match = ftsQuery(query);
  if (!match || !scopeId) return [];

  const rows = getDb()
    .prepare(
      `SELECT m.id, m.text, m.type, m.confidence
       FROM memories_fts f JOIN memories m ON m.id = f.rowid
       WHERE memories_fts MATCH ? AND m.scope = ? AND m.scope_id = ?
       ORDER BY rank LIMIT ?`,
    )
    .all(match, scope, scopeId, limit);

  if (rows.length) {
    const touch = getDb().prepare('UPDATE memories SET last_used_at = ? WHERE id = ?');
    for (const row of rows) touch.run(Date.now(), row.id);
  }
  return rows;
}

// Facts to inject into a conversation's system prompt.
export function recallForContext({ userId, chatId, isGroup = false, limit = 8 }) {
  // Recent facts are more useful than an FTS wildcard for recall.
  const db = getDb();
  const recent = (scope, scopeId, take) =>
    db
      .prepare(
        'SELECT id, text, type FROM memories WHERE scope = ? AND scope_id = ? ORDER BY COALESCE(last_used_at, created_at) DESC LIMIT ?',
      )
      .all(scope, scopeId, take);

  const result = [];
  if (!isGroup && userId) result.push(...recent('user', userId, limit));
  if (chatId) result.push(...recent('chat', chatId, isGroup ? limit : Math.floor(limit / 2)));

  return result.map((row) => `- (${row.type}) ${row.text}`);
}

export function listMemories({ scope, scopeId, limit = 20 }) {
  return getDb()
    .prepare(
      'SELECT id, type, text, confidence, created_at FROM memories WHERE scope = ? AND scope_id = ? ORDER BY created_at DESC LIMIT ?',
    )
    .all(scope, scopeId, limit);
}

export function forgetMemory(id, { scope, scopeId }) {
  const info = getDb()
    .prepare('DELETE FROM memories WHERE id = ? AND scope = ? AND scope_id = ?')
    .run(id, scope, scopeId);
  return info.changes > 0;
}

export function clearMemories({ scope, scopeId }) {
  const info = getDb()
    .prepare('DELETE FROM memories WHERE scope = ? AND scope_id = ?')
    .run(scope, scopeId);
  return Number(info.changes);
}

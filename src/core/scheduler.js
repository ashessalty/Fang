// Scheduled tasks: `.remind 10m stretch` runs a prompt in a chat later.
import { getDb } from './db.js';

const UNIT_MS = { s: 1000, m: 60000, h: 3600000, d: 86400000 };

// Parses "10m", "2h", "1h30m", "45s", "1d".
export function parseDuration(text = '') {
  const re = /(\d+)\s*(s|m|h|d)/gi;
  let total = 0;
  let found = false;
  let match;
  while ((match = re.exec(String(text)))) {
    found = true;
    total += parseInt(match[1], 10) * UNIT_MS[match[2].toLowerCase()];
  }
  return found ? total : null;
}

export function addSchedule({ chatId, createdBy, prompt, runAt, cron = null }) {
  if (!chatId || !createdBy || !prompt) throw new Error('chatId, createdBy and prompt are required');
  const info = getDb()
    .prepare(
      'INSERT INTO schedules (chat_id, created_by, cron, run_at, prompt) VALUES (?, ?, ?, ?, ?)',
    )
    .run(chatId, createdBy, cron, runAt ?? null, prompt);
  return Number(info.lastInsertRowid);
}

export function listSchedules(chatId) {
  return getDb()
    .prepare('SELECT id, run_at, cron, prompt, enabled FROM schedules WHERE chat_id = ? ORDER BY id')
    .all(chatId);
}

export function cancelSchedule(id, chatId) {
  const info = getDb()
    .prepare('DELETE FROM schedules WHERE id = ? AND chat_id = ?')
    .run(id, chatId);
  return Number(info.changes) > 0;
}

export function dueSchedules(now = Date.now()) {
  return getDb()
    .prepare(
      'SELECT * FROM schedules WHERE enabled = 1 AND run_at IS NOT NULL AND run_at <= ? ORDER BY run_at',
    )
    .all(now);
}

function markDone(id) {
  getDb().prepare('UPDATE schedules SET enabled = 0 WHERE id = ?').run(id);
}

// Runs due tasks every `intervalMs`. `onDue(task)` performs the work.
export function startScheduler({ onDue, intervalMs = 15000 } = {}) {
  const timer = setInterval(async () => {
    for (const task of dueSchedules()) {
      try {
        await onDue?.(task);
      } catch (error) {
        console.error('[ SCHED ] task failed:', error?.message || error);
      } finally {
        markDone(task.id);
      }
    }
  }, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}

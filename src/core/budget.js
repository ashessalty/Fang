// Token budgets per user, per chat and globally for the current day.
import { getDb } from './db.js';

const DAY = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const int = (value, fallback) => {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export function budgetLimits() {
  return {
    user: int(process.env.FANG_BUDGET_USER, 50000),
    chat: int(process.env.FANG_BUDGET_CHAT, 200000),
    global: int(process.env.FANG_BUDGET_GLOBAL, 1000000),
  };
}

export function addUsage(userId, chatId, { input = 0, output = 0 } = {}) {
  const db = getDb();
  db.prepare(
    `INSERT INTO usage (day, user_id, chat_id, tokens_in, tokens_out) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(day, user_id, chat_id) DO UPDATE SET
       tokens_in = tokens_in + excluded.tokens_in,
       tokens_out = tokens_out + excluded.tokens_out`,
  ).run(DAY(), userId || '', chatId || '', input || 0, output || 0);
}

export function getUsage(userId, chatId) {
  const db = getDb();
  const day = DAY();
  const sum = (sql, ...args) => Number(db.prepare(sql).get(day, ...args)?.total) || 0;
  return {
    user: sum(
      'SELECT SUM(tokens_in + tokens_out) AS total FROM usage WHERE day = ? AND user_id = ?',
      userId || '',
    ),
    chat: sum(
      'SELECT SUM(tokens_in + tokens_out) AS total FROM usage WHERE day = ? AND chat_id = ?',
      chatId || '',
    ),
    global: sum('SELECT SUM(tokens_in + tokens_out) AS total FROM usage WHERE day = ?'),
  };
}

export function checkBudget(userId, chatId) {
  const limits = budgetLimits();
  const usage = getUsage(userId, chatId);

  if (usage.user >= limits.user) {
    return { allowed: false, reason: 'daily token budget for you is used up', usage, limits };
  }
  if (usage.chat >= limits.chat) {
    return { allowed: false, reason: 'daily token budget for this chat is used up', usage, limits };
  }
  if (usage.global >= limits.global) {
    return { allowed: false, reason: 'the global daily token budget is used up', usage, limits };
  }

  const warn =
    usage.user >= limits.user * 0.8 ||
    usage.chat >= limits.chat * 0.8 ||
    usage.global >= limits.global * 0.8;

  return { allowed: true, warn, usage, limits };
}

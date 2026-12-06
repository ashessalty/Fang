// Fang agent storage (SQLite via Node's built-in node:sqlite).
// Database file: FANG_DB or ~/.fang/fang.db
import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import os from 'os';
import { dirname, join } from 'path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT,
  role TEXT NOT NULL DEFAULT 'stranger',
  paired_at INTEGER
);

CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT,
  pi_session_id TEXT,
  settings_json TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY,
  scope TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  confidence REAL DEFAULT 0.7,
  created_at INTEGER,
  last_used_at INTEGER
);

CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(text, content='memories', content_rowid='id');

CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
  INSERT INTO memories_fts (rowid, text) VALUES (new.id, new.text);
END;
CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
  INSERT INTO memories_fts (memories_fts, rowid, text) VALUES ('delete', old.id, old.text);
END;
CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
  INSERT INTO memories_fts (memories_fts, rowid, text) VALUES ('delete', old.id, old.text);
  INSERT INTO memories_fts (rowid, text) VALUES (new.id, new.text);
END;

CREATE TABLE IF NOT EXISTS usage (
  day TEXT, user_id TEXT, chat_id TEXT,
  tokens_in INTEGER DEFAULT 0, tokens_out INTEGER DEFAULT 0,
  PRIMARY KEY (day, user_id, chat_id)
);

CREATE TABLE IF NOT EXISTS schedules (
  id INTEGER PRIMARY KEY,
  chat_id TEXT NOT NULL, created_by TEXT NOT NULL,
  cron TEXT, run_at INTEGER, prompt TEXT NOT NULL,
  enabled INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS audit (
  ts INTEGER, chat_id TEXT, user_id TEXT,
  tool TEXT, allowed INTEGER, reason TEXT
);

CREATE TABLE IF NOT EXISTS pairing_codes (
  code TEXT PRIMARY KEY,
  created_by TEXT NOT NULL,
  created_at INTEGER,
  expires_at INTEGER,
  used_by TEXT
);
`;

let db = null;

export function getDb() {
  if (db) return db;
  const file = process.env.FANG_DB || join(os.homedir(), '.fang', 'fang.db');
  fs.mkdirSync(dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  return db;
}

export function closeDb() {
  if (!db) return;
  try {
    db.close();
  } finally {
    db = null;
  }
}

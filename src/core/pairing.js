// One-time pairing codes: an owner generates a code, a stranger redeems it
// to become a member. Codes expire and can be used once.
import { getDb } from './db.js';
import { markPaired, setUserRole } from './roles.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode(length = 8) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return code;
}

export function createPairingCode(createdBy, ttlMinutes = 15) {
  const code = randomCode();
  const now = Date.now();
  const expiresAt = now + ttlMinutes * 60000;
  getDb()
    .prepare(
      'INSERT INTO pairing_codes (code, created_by, created_at, expires_at) VALUES (?, ?, ?, ?)',
    )
    .run(code, createdBy, now, expiresAt);
  return { code, expiresAt };
}

export function redeemPairingCode(code, userId) {
  const db = getDb();
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return { ok: false, error: 'no code given' };

  const row = db.prepare('SELECT * FROM pairing_codes WHERE code = ?').get(normalized);
  if (!row) return { ok: false, error: 'invalid code' };
  if (row.used_by) return { ok: false, error: 'code already used' };
  if (row.expires_at < Date.now()) return { ok: false, error: 'code expired' };

  db.prepare('UPDATE pairing_codes SET used_by = ? WHERE code = ?').run(userId, row.code);
  setUserRole(userId, 'member');
  markPaired(userId);
  return { ok: true };
}

// Small shared helpers.
import fs from 'fs';
import { join } from 'path';

export function clearTmp(dirs = []) {
  for (const dir of dirs) {
    try {
      for (const entry of fs.readdirSync(dir)) {
        if (entry === '.gitkeep') continue;
        fs.rmSync(join(dir, entry), { recursive: true, force: true });
      }
    } catch {
      // Folder missing or locked: nothing to clean.
    }
  }
}

// Throttles repeated error logs: returns true for the first `max` calls
// per `windowMs`, then false until the window resets.
export function shouldLogError(counters, key, windowMs = 60000, max = 3) {
  const now = Date.now();
  const entry = counters[key] || (counters[key] = { count: 0, since: now });

  if (now - entry.since > windowMs) {
    entry.count = 0;
    entry.since = now;
  }

  entry.count += 1;
  return entry.count <= max;
}

export function clockString(ms) {
  const seconds = Math.floor(ms / 1000);
  const units = [
    ['d', Math.floor(seconds / 86400)],
    ['h', Math.floor((seconds % 86400) / 3600)],
    ['m', Math.floor((seconds % 3600) / 60)],
    ['s', seconds % 60],
  ];
  return (
    units
      .filter(([, value]) => value)
      .map(([unit, value]) => `${value}${unit}`)
      .join(' ') || '0s'
  );
}

// true when the value is null or undefined.
export function nullish(value) {
  return !(value !== null && value !== undefined);
}

// Persona: Markdown identity files appended to the agent's system prompt.
// Lookup order: FANG_SOUL_DIR, ./config/soul, ~/.fang/soul.
import fs from 'fs';
import os from 'os';
import { join } from 'path';

let cache = { key: '', text: '' };

function soulDirs() {
  return [
    process.env.FANG_SOUL_DIR,
    join(process.cwd(), 'config', 'soul'),
    join(os.homedir(), '.fang', 'soul'),
  ].filter(Boolean);
}

export function loadSoul() {
  const parts = [];
  let key = '';

  for (const dir of soulDirs()) {
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((file) => file.endsWith('.md')).sort();
    } catch {
      continue;
    }
    if (!files.length) continue;

    const dirParts = [];
    for (const file of files) {
      const full = join(dir, file);
      try {
        const stat = fs.statSync(full);
        key += `${full}:${stat.mtimeMs};`;
        dirParts.push(fs.readFileSync(full, 'utf8').trim());
      } catch {}
    }
    if (dirParts.length) {
      parts.push(dirParts.join('\n\n'));
      break; // first directory with soul files wins
    }
  }

  if (key && key === cache.key) return cache.text;
  const text = parts.join('\n\n');
  cache = { key, text };
  return text;
}

export function composeSystemPrompt(base = '') {
  const soul = loadSoul();
  return [base.trim(), soul].filter(Boolean).join('\n\n');
}

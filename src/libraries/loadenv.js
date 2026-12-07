// loadenv.js — loads variables from a .env file (if it exists) into
// process.env, WITHOUT overriding variables that are already defined
// (panel / system variables take priority).
//
// The bot did NOT use dotenv (it is not in package.json), so a .env file was
// never read. This loader is built in: no new dependencies and no npm install.
// It is imported as the FIRST import of main.js so the variables are
// available before any library or plugin reads them.
//
// .env format (in the bot root, next to main.js and package.json):
//   JD_API_URL=https://your-server/api
//   JD_FILE_URL=https://your-server/files
//   JD_API_USER=fang
//   JD_API_PASSWORD=your-password
// Accepted: "export KEY=value" lines, values wrapped in single or double
// quotes, and # comments. .env is already in .gitignore, so it is never
// pushed to the repo.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const VALID_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

function findEnvFile() {
  const candidates = [];

  // Project root (this file lives in src/libraries/).
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(path.join(here, '..', '..', '.env'));
  } catch {
    /* no import.meta: ignore */
  }

  // Directory the bot was started from.
  candidates.push(path.join(process.cwd(), '.env'));

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* try the next one */
    }
  }
  return null;
}

/** Parses one .env line. Returns [key, value] or null if the line is not an assignment. */
function parseLine(rawLine) {
  let line = rawLine.trim();
  if (!line || line.startsWith('#')) return null;
  if (line.startsWith('export ')) line = line.slice(7).trim();

  const eq = line.indexOf('=');
  if (eq <= 0) return null;

  const key = line.slice(0, eq).trim();
  if (!VALID_KEY.test(key)) return null;

  let value = line.slice(eq + 1).trim();

  // Remove quotes wrapping the whole value.
  const quoted =
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")));
  if (quoted) value = value.slice(1, -1);

  return [key, value];
}

export function loadEnv() {
  const file = findEnvFile();
  if (!file) return;

  try {
    // Strip a UTF-8 BOM (added by some Windows editors) and support CRLF.
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

    for (const rawLine of text.split(/\r?\n/)) {
      const parsed = parseLine(rawLine);
      if (!parsed) continue;

      const [key, value] = parsed;
      if (key in process.env) continue; // panel / system variables win
      process.env[key] = value;
    }
  } catch {
    // Unreadable .env: do not break startup, panel variables keep working.
  }
}

loadEnv();

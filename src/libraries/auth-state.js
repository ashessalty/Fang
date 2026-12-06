// Session file helpers (no Baileys dependency, safe for the supervisor process).
import fs from 'fs';
import { join } from 'path';

// Baileys can persist auth either as a folder of files or packed into a single JSON file.
export const SINGLE_FILE = 'FangSession.json';

export function hasExistingSession(authFile = global.authFile, singleFile = SINGLE_FILE) {
  if (!authFile) return false;
  const candidates = [
    join(process.cwd(), singleFile),
    join(process.cwd(), authFile, singleFile),
    join(process.cwd(), authFile, 'creds.json'),
  ];
  return candidates.some((file) => fs.existsSync(file));
}

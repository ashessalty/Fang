// Language file loader with fallback to English.
import fs from 'fs';
import { join } from 'path';

const cache = new Map();

function readLanguage(language) {
  const dir = join(process.cwd(), 'src', 'languages');
  const file = join(dir, `${language}.json`);

  if (cache.has(file)) return cache.get(file);

  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    try {
      data = JSON.parse(fs.readFileSync(join(dir, 'en.json'), 'utf8'));
    } catch {
      data = {};
    }
  }

  cache.set(file, data);
  return data;
}

export function getTranslator(language, section) {
  const data = readLanguage(language || global.defaultLenguaje || 'en');
  return data?.handler?.[section] || {};
}

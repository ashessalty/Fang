import fs from 'fs';
import path, {dirname} from 'path';
import {spawnSync} from 'child_process';
import {fileURLToPath} from 'url';
import {createRequire} from 'module';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const require = createRequire(__dirname);
// Se revisan la raíz y las carpetas de package.json.directories de forma
// RECURSIVA. Antes solo se leía el primer nivel de cada carpeta y
// src/libraries/ (y cualquier subcarpeta de plugins/) quedaba fuera.
const folders = ['.', ...Object.keys(require(path.join(__dirname, '../package.json')).directories ?? {})];
const files = new Set();
function collect(folder) {
  for (const entry of fs.readdirSync(folder, {withFileTypes: true})) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      collect(full);
    } else if (entry.name.endsWith('.js')) {
      files.add(path.resolve(full));
    }
  }
}
for (const folder of folders) collect(folder);

// Node's own parser instead of syntax-error/acorn: the installed acorn is
// too old for modern syntax (??=, ||=, class fields...) and gave false errors.
const failed = [];
for (const file of files) {
  if (file == __filename) continue;
  const res = spawnSync(process.execPath, ['--check', file], {encoding: 'utf8'});
  if (res.status !== 0) {
    failed.push(file);
    console.error(`FAILED ${file}\n${res.stderr || res.stdout}`);
  }
}
if (failed.length) {
  console.error(`\n${failed.length} of ${files.size} files failed.`);
  process.exit(1);
}
console.log(`Checked ${files.size} files: OK`);

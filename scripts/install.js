// Cross-platform Fang installer. Runs on Windows, Linux and macOS:
//   node scripts/install.js
import { spawnSync } from 'child_process';
import fs from 'fs';
import { join } from 'path';

const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';
const git = 'git';

function run(command, args, options = {}) {
  return spawnSync(command, args, { stdio: 'inherit', shell: isWindows, ...options });
}

// 1. Node.js version
const major = Number(process.versions.node.split('.')[0]);
if (major < 20) {
  console.error(`Node ${process.version} is too old. Fang needs Node.js 22 or newer.`);
  process.exit(1);
}
console.log(`Node ${process.version} on ${process.platform} detected.`);

// 2. Make npm's git clones use HTTPS (GitHub over SSH is often blocked).
run(git, ['config', 'url."https://github.com/".insteadOf', 'ssh://git@github.com/'], {
  stdio: 'ignore',
});

// 3. Dependencies
console.log('Installing dependencies (this can take a while)...');
const install = run(npm, ['install', '--omit=optional', '--no-audit', '--no-fund'], {
  env: {
    ...process.env,
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'url.https://github.com/.insteadOf',
    GIT_CONFIG_VALUE_0: 'ssh://git@github.com/',
  },
});
if (install.status !== 0) {
  console.error('npm install failed. Fix the error above and run this again.');
  process.exit(install.status ?? 1);
}

// 4. Configuration file
const envPath = join(process.cwd(), '.env');
if (!fs.existsSync(envPath) && fs.existsSync('.env.example')) {
  fs.copyFileSync('.env.example', envPath);
  console.log('Created .env from .env.example (edit it to add owners and API keys).');
}

console.log(`
Done. Next steps:
  npm start      # connect to WhatsApp
  npm run qr     # pair with a QR code
  npm run code   # pair with a text code
  npm run tui    # terminal interface
`);

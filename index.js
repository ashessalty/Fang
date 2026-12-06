// Fang entry point (supervisor process).
// Adapted from TheMystic-Bot-MD (c) BrunoSobrino - GPL-3.0-or-later
// https://github.com/BrunoSobrino/TheMystic-Bot-MD
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import cluster from 'cluster';
import cfonts from 'cfonts';
import readline from 'readline';
import yargs from 'yargs';
import chalk from 'chalk';
import fs from 'fs';
import './config.js';
import { hasExistingSession, SINGLE_FILE } from './src/libraries/auth-state.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const { say } = cfonts;
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

const MAIN_FILE = 'main.js';
let isRunning = false;
let childProcess = null;
let restarting = false;
let shuttingDown = false;

const question = (text) => new Promise((resolve) => rl.question(text, resolve));

function banner() {
  say('Fang', {
    font: 'chrome',
    align: 'center',
    gradient: ['red', 'magenta'],
  });
  say('WhatsApp AI agent', {
    font: 'console',
    align: 'center',
    gradient: ['red', 'magenta'],
  });
}

function ensureAuthFolder() {
  const authPath = join(__dirname, global.authFile);
  if (!fs.existsSync(authPath)) {
    fs.mkdirSync(authPath, { recursive: true });
  }
}

function hasSession() {
  return hasExistingSession(global.authFile, SINGLE_FILE);
}

function normalizePhoneNumber(raw) {
  let number = String(raw).replace(/[^\d+]/g, '');
  if (number.startsWith('+52') && !number.startsWith('+521')) {
    number = number.replace('+52', '+521');
  } else if (number.startsWith('52') && !number.startsWith('521')) {
    number = `+521${number.slice(2)}`;
  } else if (number.startsWith('52') && number.length >= 12) {
    number = `+${number}`;
  } else if (!number.startsWith('+')) {
    number = `+${number}`;
  }
  return number;
}

const isValidPhoneNumber = (number) => /^\+\d{7,15}$/.test(number);

function flagValue(argv, name) {
  const hit = argv.find((arg) => arg === name || arg.startsWith(`${name}=`));
  if (!hit) return null;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1).split('=')[0] : null;
}

async function resolvePairingArgs() {
  const argv = process.argv.slice(2);

  let method = flagValue(argv, '--method');
  if (!method) {
    if (argv.includes('qr')) method = 'qr';
    else if (argv.includes('code')) method = 'code';
  }

  let phone = flagValue(argv, '--phone');

  if (!method) {
    const option = await question(
      chalk.yellowBright.bold('Select an option (number only):\n') +
        chalk.white.bold('1. Pair with QR code\n2. Pair with 8-digit text code\n-> '),
    );
    method = option.trim() === '2' ? 'code' : 'qr';
  }

  if (method === 'code') {
    let number = phone ? normalizePhoneNumber(phone) : null;
    if (!number || !isValidPhoneNumber(number)) {
      const input = await question(
        chalk.yellowBright.bold('\nEnter your WhatsApp number:\n') +
          chalk.white.bold('Example: +5219996125657\n-> '),
      );
      number = normalizePhoneNumber(input);
      if (!isValidPhoneNumber(number)) {
        console.log(
          chalk.bgRed(
            chalk.white.bold(
              '[ ERROR ] Invalid number. Use the international format, e.g. +5219996125657\n',
            ),
          ),
        );
        process.exit(1);
      }
    }
    return ['--method=code', `--phone=${number}`];
  }

  return ['--method=qr'];
}

function launch(exec, args) {
  const setup =
    typeof cluster.setupPrimary === 'function'
      ? cluster.setupPrimary.bind(cluster)
      : cluster.setupMaster.bind(cluster);
  setup({ exec, args });
  childProcess = cluster.fork();
  wireChild();
}

function wireChild() {
  const child = childProcess;

  child.on('message', (data) => {
    console.log(chalk.green.bold('[ CHILD ]'), data);
    if (data === 'reset') restart();
    else if (data === 'uptime') child.send(process.uptime());
  });

  child.on('exit', (code, signal) => {
    console.log(chalk.yellow.bold(`[ CHILD ] exited (${code ?? signal ?? 'unknown'})`));
    childProcess = null;
    isRunning = false;
    if (!restarting && !shuttingDown && (code !== 0 || signal === 'SIGTERM')) {
      console.log(chalk.yellow.bold('[ SUPERVISOR ] restarting in 1s...'));
      setTimeout(() => start(MAIN_FILE), 1000);
    }
    restarting = false;
  });
}

function restart() {
  if (!childProcess) return;
  restarting = true;
  childProcess.removeAllListeners();
  childProcess.kill('SIGTERM');
  childProcess = null;
  isRunning = false;
  console.log(chalk.yellow.bold('[ SUPERVISOR ] restarting in 1s...'));
  setTimeout(() => start(MAIN_FILE), 1000);
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(chalk.yellow.bold('\n[ SUPERVISOR ] shutting down...'));
  rl.close();
  if (childProcess) childProcess.kill('SIGTERM');
  process.exit(0);
}

async function start(file) {
  if (isRunning || shuttingDown) return;
  isRunning = true;

  banner();
  ensureAuthFolder();

  const exec = join(__dirname, file);
  if (!fs.existsSync(exec)) {
    console.log(
      chalk.bgRed(chalk.white.bold(`[ ERROR ] ${file} is missing. Send it over and run again.`)),
    );
    isRunning = false;
    return;
  }

  const args = hasSession() ? process.argv.slice(2) : await resolvePairingArgs();
  launch(exec, args);
}

const cli = yargs(process.argv.slice(2)).argv;
if (!cli.test) {
  rl.on('line', (line) => {
    const cmd = line.trim();
    if (cmd === 'reset') restart();
    else if (cmd === 'uptime' && childProcess) childProcess.send(process.uptime());
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

try {
  await start(MAIN_FILE);
} catch (error) {
  console.error(chalk.red.bold('[ CRITICAL ERROR ]:'), error);
  process.exit(1);
}

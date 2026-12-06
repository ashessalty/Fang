// Fang main process: WhatsApp connection, auth, handler and plugin loading.
// Adapted from TheMystic-Bot-MD (c) BrunoSobrino - GPL-3.0-or-later
// https://github.com/BrunoSobrino/TheMystic-Bot-MD
import './src/libraries/loadenv.js';
import './config.js';
import { createRequire } from 'module';
import path, { join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { platform } from 'process';
import fs, { existsSync, readdirSync, readFileSync, watch } from 'fs';
import yargs from 'yargs';
import lodash from 'lodash';
import chalk from 'chalk';
import syntaxerror from 'syntax-error';
import { format } from 'util';
import pino from 'pino';
import { Boom } from '@hapi/boom';
import { Low, JSONFile } from 'lowdb';
import NodeCache from 'node-cache';
import qrcode from 'qrcode-terminal';
import readline from 'readline';
import { makeWASocket, protoType, serialize } from './src/libraries/simple.js';
import store from './src/libraries/store.js';
import { DisconnectReason, makeCacheableSignalKeyStore } from 'baileys';
import { hasExistingSession, SINGLE_FILE } from './src/libraries/auth-state.js';
import { loadAuthState } from './src/libraries/auth.js';
import { fetchLatestWaVersion } from './src/libraries/wa-version.js';
import { PHONENUMBER_MCC } from './src/libraries/country-codes.js';
import { clearTmp, shouldLogError } from './src/libraries/functions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { chain } = lodash;

// Compatibility helpers (used by plugins and the plugin loader).
global.__filename = function filename(pathURL = import.meta.url, rmPrefix = platform !== 'win32') {
  return rmPrefix
    ? /file:\/\/\//.test(pathURL)
      ? fileURLToPath(pathURL)
      : pathURL
    : pathToFileURL(pathURL).toString();
};
global.__dirname = function dirname(pathURL) {
  return path.dirname(global.__filename(pathURL, true));
};
global.__require = function require(dir = import.meta.url) {
  return createRequire(dir);
};

global.opts = yargs(process.argv.slice(2)).exitProcess(false).parse();
global.prefix = new RegExp('^[#!/.]');
global.db = new Low(new JSONFile(`${global.opts._[0] ? global.opts._[0] + '_' : ''}database.json`));

global.loadDatabase = async function loadDatabase() {
  if (global.db.READ) {
    return new Promise((resolve) => {
      const timer = setInterval(async () => {
        if (!global.db.READ) {
          clearInterval(timer);
          resolve(global.db.data == null ? global.loadDatabase() : global.db.data);
        }
      }, 1000);
    });
  }
  if (global.db.data !== null) return;
  global.db.READ = true;
  await global.db.read().catch(console.error);
  global.db.READ = null;
  global.db.data = {
    users: {},
    chats: {},
    stats: {},
    msgs: {},
    sticker: {},
    settings: {},
    ...(global.db.data || {}),
  };
  global.db.chain = chain(global.db.data);
};
await loadDatabase();

// Message prototype extensions + serializers must exist before any socket.
protoType();
serialize();

// --- Session -----------------------------------------------------------
const { state, saveCreds, backend } = await loadAuthState(global.authFile, SINGLE_FILE);
console.log(
  chalk.cyan(
    `[ INFO ] Session: ${
      backend === 'single-file' ? `single file (${SINGLE_FILE})` : `multi-file (${global.authFile}/)`
    }.`,
  ),
);

const sessionResetHint =
  backend === 'single-file'
    ? `delete ${SINGLE_FILE} and the ${global.authFile} folder (backup), then pair again`
    : `delete the ${global.authFile} folder, then pair again`;

const version = await fetchLatestWaVersion();
if (!version) {
  throw new Error(
    'Could not fetch the current WhatsApp Web version. Check your connection and try again.',
  );
}

// --- Pairing method ----------------------------------------------------
let phoneNumber =
  global.botnumber || process.argv.find((arg) => arg.startsWith('--phone='))?.split('=')[1];
const methodCodeQR = process.argv.includes('--method=qr');
const methodCode = !!phoneNumber || process.argv.includes('--method=code');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const question = (text) => new Promise((resolve) => rl.question(text, resolve));

let opcion;
if (methodCodeQR) opcion = '1';
if (!methodCodeQR && !methodCode && !hasExistingSession(global.authFile, SINGLE_FILE)) {
  do {
    opcion = await question(
      '[ INFO ] Select an option:\n1. Pair with QR code\n2. Pair with 8-digit text code\n-> ',
    );
    if (!/^[1-2]$/.test(opcion)) console.log('[ WARN ] Please select 1 or 2.\n');
  } while (!/^[1-2]$/.test(opcion));
}

// --- Socket ------------------------------------------------------------
const msgRetryCounterCache = new NodeCache({ stdTTL: 0, checkperiod: 0 });
const userDevicesCache = new NodeCache({ stdTTL: 0, checkperiod: 0 });

const connectionOptions = {
  logger: pino({ level: 'silent' }),
  browser:
    opcion === '1' || methodCodeQR ? ['Fang', 'Safari', '2.0.0'] : ['Ubuntu', 'Chrome', '20.0.04'],
  auth: {
    creds: state.creds,
    keys: makeCacheableSignalKeyStore(
      state.keys,
      pino({ level: 'fatal' }).child({ level: 'fatal' }),
    ),
  },
  markOnlineOnConnect: false,
  generateHighQualityLinkPreview: true,
  syncFullHistory: false,
  getMessage: async (key) => {
    try {
      const msg = await store.loadMessage(key.remoteJid, key.id);
      return msg?.message || '';
    } catch {
      return '';
    }
  },
  msgRetryCounterCache,
  userDevicesCache,
  defaultQueryTimeoutMs: undefined,
  cachedGroupMetadata: (jid) => global.conn?.chats?.[jid] ?? {},
  keepAliveIntervalMs: 55000,
  maxIdleTimeMs: 60000,
  version,
};

function createSocket(oldChats) {
  global.conn = makeWASocket(connectionOptions, oldChats ? { chats: oldChats } : {});
  global.conn.isInit = false;
  global.conn.ev.on('connection.update', connectionUpdate);
  global.conn.ev.on('creds.update', saveCreds);
  return global.conn;
}

// --- Connection lifecycle ---------------------------------------------
let hasOpenedOnce = false;
const errorCounters = {};

async function connectionUpdate(update) {
  const { connection, lastDisconnect, isNewLogin, qr } = update;

  if (isNewLogin) global.conn.isInit = true;

  if (qr) {
    console.log(chalk.yellow('[ INFO ] Scan the QR code:'));
    qrcode.generate(qr, { small: true });
    global.panelEmit?.('qr', qr);
  }

  if (connection === 'open') {
    hasOpenedOnce = true;
    console.log(chalk.green('[ INFO ] Connected to WhatsApp.'));
    global.panelEmit?.('state', {
      connected: true,
      number: global.conn?.user?.id?.split('@')[0] || '',
      plugins: Object.keys(global.plugins || {}).length,
      uptime: '0h 0m 0s',
    });
  }

  if (connection !== 'close') return;

  const reason = new Boom(lastDisconnect?.error)?.output?.statusCode;

  switch (reason) {
    case DisconnectReason.badSession:
      if (shouldLogError(errorCounters, 'badSession')) {
        console.log(chalk.red(`[ ERROR ] Bad session. ${sessionResetHint}.`));
      }
      await global.reloadHandler(true);
      break;
    case DisconnectReason.connectionClosed:
      if (shouldLogError(errorCounters, 'connectionClosed')) {
        console.log(chalk.yellow('[ WARN ] Connection closed, reconnecting...'));
      }
      await global.reloadHandler(true);
      break;
    case DisconnectReason.connectionLost:
      if (shouldLogError(errorCounters, 'connectionLost')) {
        console.log(chalk.yellow('[ WARN ] Connection lost, reconnecting...'));
      }
      await global.reloadHandler(true);
      break;
    case DisconnectReason.connectionReplaced:
      if (shouldLogError(errorCounters, 'connectionReplaced')) {
        console.log(chalk.yellow('[ WARN ] Connection replaced by another session, reconnecting...'));
      }
      await global.reloadHandler(true);
      break;
    case DisconnectReason.loggedOut:
      if (shouldLogError(errorCounters, 'loggedOut')) {
        console.log(chalk.red(`[ ERROR ] Logged out. ${sessionResetHint}.`));
      }
      process.exit(0);
      break;
    case DisconnectReason.restartRequired:
      // After the first pairing WhatsApp asks for a restart (515). It is
      // part of the protocol, not an error: reconnect quietly.
      if (hasOpenedOnce && shouldLogError(errorCounters, 'restartRequired')) {
        console.log(chalk.yellow('[ WARN ] Restart required, reconnecting...'));
      }
      await global.reloadHandler(true);
      break;
    case DisconnectReason.timedOut:
      if (shouldLogError(errorCounters, 'timedOut')) {
        console.log(chalk.yellow('[ WARN ] Connection timed out, reconnecting...'));
      }
      await global.reloadHandler(true);
      break;
    case 405:
      if (shouldLogError(errorCounters, '405')) {
        console.log(chalk.yellow('[ WARN ] Outdated WhatsApp Web version, refreshing and reconnecting...'));
      }
      await global.reloadHandler(true);
      break;
    default:
      if (shouldLogError(errorCounters, `unknown_${reason}`)) {
        console.log(chalk.yellow(`[ WARN ] Disconnected (${reason ?? 'unknown'}), reconnecting...`));
      }
      await global.reloadHandler(true);
  }
}

// --- Plugins ------------------------------------------------------------
const pluginFolder = join(__dirname, 'plugins');
if (!existsSync(pluginFolder)) fs.mkdirSync(pluginFolder, { recursive: true });
const pluginFilter = (filename) => /\.js$/.test(filename);
global.plugins = {};

// Every .js file under plugins/ (subfolders included), keyed by its
// relative path with forward slashes, e.g. "games/game-ttt.js".
function* walkPlugins(dir, base = '') {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walkPlugins(full, rel);
    else if (pluginFilter(entry.name)) yield { rel, full };
  }
}

async function filesInit() {
  let failed = 0;
  for (const { rel, full } of walkPlugins(pluginFolder)) {
    try {
      const module = await import(pathToFileURL(full).href);
      global.plugins[rel] = module.default || module;
    } catch (error) {
      failed += 1;
      console.error(
        chalk.red(`[ ERROR ] Failed to load plugin ${rel}:`),
        error?.message || error,
      );
      delete global.plugins[rel];
    }
  }
  const loaded = Object.keys(global.plugins).length;
  console.log(
    chalk.cyan(`[ INFO ] Plugins loaded: ${loaded}${failed ? `, failed: ${failed}` : ''}.`),
  );
}
await filesInit();

global.reload = async (_ev, rawFilename) => {
  if (!rawFilename) return;
  const filename = String(rawFilename).replace(/\\/g, '/');
  if (!pluginFilter(filename)) return;
  const dir = join(pluginFolder, filename);

  if (filename in global.plugins) {
    if (existsSync(dir)) {
      console.log(chalk.cyan(`[ INFO ] Updated plugin: ${filename}`));
    } else {
      console.log(chalk.yellow(`[ WARN ] Deleted plugin: ${filename}`));
      return delete global.plugins[filename];
    }
  } else {
    console.log(chalk.cyan(`[ INFO ] New plugin: ${filename}`));
  }

  if (!existsSync(dir)) return;

  const err = syntaxerror(readFileSync(dir), filename, {
    sourceType: 'module',
    allowAwaitOutsideFunction: true,
  });
  if (err) {
    console.error(chalk.red(`[ ERROR ] Syntax error in '${filename}':\n${format(err)}`));
    return;
  }

  try {
    const module = await import(`${pathToFileURL(dir).href}?update=${Date.now()}`);
    global.plugins[filename] = module.default || module;
  } catch (error) {
    console.error(chalk.red(`[ ERROR ] Failed to reload plugin '${filename}':\n${format(error)}`));
  } finally {
    global.plugins = Object.fromEntries(
      Object.entries(global.plugins).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
};
Object.freeze(global.reload);

// Watch every plugin directory (recursive fs.watch is not portable).
function watchPluginDirs(dir) {
  try {
    watch(dir, (_event, filename) => {
      if (!filename) return;
      global.reload(_event, path.relative(pluginFolder, join(dir, filename)));
    });
  } catch {}
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) watchPluginDirs(join(dir, entry.name));
  }
}
watchPluginDirs(pluginFolder);

// --- Handler ------------------------------------------------------------
let isInit = true;
let handler = await import('./handler.js').catch(() => ({}));

global.reloadHandler = async function (restartConn) {
  try {
    const Handler = await import(`./handler.js?update=${Date.now()}`).catch(() => null);
    if (Handler && Object.keys(Handler).length) handler = Handler;
  } catch (error) {
    console.error(chalk.red('[ ERROR ] Failed to reload handler:'), error);
  }

  if (restartConn) {
    const oldChats = global.conn?.chats;
    try {
      global.conn?.ws?.close();
    } catch {}
    try {
      global.conn?.ev?.removeAllListeners();
    } catch {}

    // Refresh the WhatsApp Web version on every reconnect: an outdated
    // version is what causes 405 / loggedOut loops.
    const fresh = await fetchLatestWaVersion().catch(() => null);
    if (fresh && fresh.join('.') !== (connectionOptions.version || []).join('.')) {
      console.log(
        chalk.cyan(
          `[ INFO ] WhatsApp Web version updated: ${(connectionOptions.version || []).join('.')} -> ${fresh.join('.')}`,
        ),
      );
      connectionOptions.version = fresh;
    }

    createSocket(oldChats);
    isInit = true;
  }

  const conn = global.conn;

  if (!isInit) {
    conn.ev.off('messages.upsert', conn.handler);
    conn.ev.off('group-participants.update', conn.participantsUpdate);
    conn.ev.off('groups.update', conn.groupsUpdate);
    conn.ev.off('message.delete', conn.onDelete);
    conn.ev.off('call', conn.onCall);
  }

  conn.handler = handler.handler?.bind(conn) ?? (() => {});
  conn.participantsUpdate = handler.participantsUpdate?.bind(conn) ?? (() => {});
  conn.groupsUpdate = handler.groupsUpdate?.bind(conn) ?? (() => {});
  conn.onDelete = handler.deleteUpdate?.bind(conn) ?? (() => {});
  conn.onCall = handler.callUpdate?.bind(conn) ?? (() => {});

  conn.ev.on('messages.upsert', conn.handler);
  conn.ev.on('group-participants.update', conn.participantsUpdate);
  conn.ev.on('groups.update', conn.groupsUpdate);
  conn.ev.on('message.delete', conn.onDelete);
  conn.ev.on('call', conn.onCall);

  isInit = false;
  return conn;
};

// --- Timers -------------------------------------------------------------
fs.mkdirSync(join(__dirname, './src/tmp'), { recursive: true });

if (!global.opts.test) {
  setInterval(async () => {
    if (global.db.data) await global.db.write();
  }, 30 * 1000);
}

setInterval(() => {
  if (!global.conn?.user) return;
  clearTmp([join(__dirname, './src/tmp')]);
}, 180 * 1000);

// --- Runtime guards -----------------------------------------------------
process.on('uncaughtException', (error) =>
  console.error(chalk.red('[ CRASH ] Uncaught exception:'), error),
);
process.on('unhandledRejection', (error) =>
  console.error(chalk.red('[ CRASH ] Unhandled rejection:'), error),
);

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    if (global.db?.data) await global.db.write();
  } catch {}
  try {
    global.conn?.ws?.close();
  } catch {}
  try {
    rl.close();
  } catch {}
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// --- Boot ---------------------------------------------------------------
createSocket();

if (!hasExistingSession(global.authFile, SINGLE_FILE) && (opcion === '2' || methodCode)) {
  opcion = '2';
  if (!global.conn.authState.creds.registered) {
    let numeroTelefono;

    if (phoneNumber) {
      numeroTelefono = phoneNumber.replace(/[^0-9]/g, '');
      if (!Object.keys(PHONENUMBER_MCC).some((code) => numeroTelefono.startsWith(code))) {
        console.log(
          chalk.red('[ ERROR ] Start with your WhatsApp country code.\nExample: +5219996125657'),
        );
        process.exit(0);
      }
    } else {
      while (true) {
        numeroTelefono = await question(
          chalk.yellow('Enter your WhatsApp number.\nExample: +5219996125657\n-> '),
        );
        numeroTelefono = numeroTelefono.replace(/[^0-9]/g, '');
        if (
          /^\d+$/.test(numeroTelefono) &&
          Object.keys(PHONENUMBER_MCC).some((code) => numeroTelefono.startsWith(code))
        ) {
          break;
        }
        console.log(
          chalk.red('[ ERROR ] Invalid number. Include the country code, e.g. +5219996125657.'),
        );
      }
      rl.close();
    }

    setTimeout(async () => {
      try {
        const pairingCode = 'FANG' + String(Math.floor(Math.random() * 10000)).padStart(4, '0');
        let code;
        try {
          // Some Baileys builds accept a custom pairing code.
          code = await global.conn.requestPairingCode(numeroTelefono, pairingCode);
        } catch {
          // Upstream Baileys generates its own code.
          code = await global.conn.requestPairingCode(numeroTelefono);
        }
        code = code?.match(/.{1,4}/g)?.join('-') || code;
        console.log(chalk.yellow('[ INFO ] Enter this pairing code in WhatsApp:'));
        console.log(chalk.bgGreen.black(` ${code} `));
      } catch (error) {
        console.error(chalk.red('[ ERROR ] Could not request the pairing code:'), error?.message || error);
      }
    }, 3000);
  }
}

await global.reloadHandler();

// Optional web panel: starts automatically once server.js exists.
if (existsSync(join(__dirname, 'server.js'))) {
  try {
    const server = await import('./server.js');
    await server.default?.(global.conn, process.env.PORT || 3000);
  } catch (error) {
    console.error(chalk.yellow('[ WARN ] Web panel failed to start:'), error?.message || error);
  }
}

// Scheduled tasks (.remind): run due prompts and post the answer in the chat.
try {
  const { startScheduler } = await import('./src/core/scheduler.js');
  startScheduler({
    onDue: async (task) => {
      const { askFang } = await import('./src/ai/fang-agent.js');
      const isGroup = task.chat_id.endsWith('@g.us');
      const answer = await askFang(task.chat_id, task.prompt, {
        userId: task.created_by,
        isGroup,
      });
      await global.conn.sendMessage(task.chat_id, { text: `Reminder: ${answer || task.prompt}` });
    },
  });
} catch (error) {
  console.error(chalk.yellow('[ WARN ] Scheduler failed to start:'), error?.message || error);
}

// Extra channels (Telegram / Discord) when their tokens are configured.
try {
  const { startChannels } = await import('./src/channels/index.js');
  await startChannels();
} catch (error) {
  console.error(chalk.yellow('[ WARN ] Extra channels failed to start:'), error?.message || error);
}

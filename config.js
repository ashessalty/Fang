// Fang global configuration.
// Everything here is available across the app as `global.*`.
import { clockString } from './src/libraries/functions.js';

global.botName = 'Fang';
global.authFile = process.env.FANG_AUTH_FILE || 'FangSession';
global.botnumber = process.env.FANG_PHONE_NUMBER || '';
global.wm = global.botName;
global.buttonsEnabled = process.env.FANG_BUTTONS !== 'false';
global.defaultLenguaje = process.env.FANG_LANGUAGE || 'en';
global.conns = global.conns || [];
global.clockString = clockString;
global.APIs = {};
global.APIKeys = {};
global.autoViewStatus = process.env.FANG_AUTO_VIEW_STATUS !== 'false';

// AI (pi-ai / pi-agent-core)
global.aiProvider = process.env.FANG_AI_PROVIDER || 'openai';
global.aiModel = process.env.FANG_AI_MODEL || 'gpt-4o-mini';
global.aiAutoReply = process.env.FANG_AI_AUTO_REPLY === 'true';

// Owners and moderators: comma-separated phone numbers (international format).
global.owner = (process.env.FANG_OWNERS || '')
  .split(',')
  .map((number) => number.trim().replace(/[^0-9]/g, ''))
  .filter(Boolean)
  .map((number) => [number, 'Owner']);

global.mods = (process.env.FANG_MODS || '')
  .split(',')
  .map((number) => number.trim().replace(/[^0-9]/g, ''))
  .filter(Boolean);

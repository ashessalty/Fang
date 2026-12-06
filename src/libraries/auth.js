// Baileys auth loading: supports the classic multi-file folder and a
// packed single-file session ({ creds, keys } in one JSON document).
import fs from 'fs';
import { dirname, join } from 'path';
import * as baileys from 'baileys';
import { SINGLE_FILE } from './auth-state.js';

const { useMultiFileAuthState, initAuthCreds, BufferJSON } = baileys;
const proto = baileys.proto ?? baileys.default?.proto;

// Same contract as useMultiFileAuthState, persisted as one JSON file.
export async function useSingleFileAuthState(filePath) {
  const read = () => {
    if (!fs.existsSync(filePath)) return null;
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'), BufferJSON.reviver);
    } catch (error) {
      console.error(
        '[ WARN ] Could not read the session file, starting fresh:',
        error?.message || error,
      );
      return null;
    }
  };

  const data = read() || {};
  const creds = data.creds || initAuthCreds();
  const keysData = data.keys || {};

  const write = () => {
    fs.mkdirSync(dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify({ creds, keys: keysData }, BufferJSON.replacer, 2));
  };

  const keys = {
    get: (type, ids) => {
      const store = keysData[type] || {};
      const result = {};
      for (const id of ids) {
        let value = store[id];
        if (type === 'app-state-sync-key' && value && proto?.Message?.AppStateSyncKeyData) {
          value = proto.Message.AppStateSyncKeyData.fromObject(value);
        }
        result[id] = value;
      }
      return result;
    },
    set: (patch) => {
      for (const type of Object.keys(patch)) {
        keysData[type] = keysData[type] || {};
        for (const id of Object.keys(patch[type])) {
          const value = patch[type][id];
          if (value === null) delete keysData[type][id];
          else keysData[type][id] = value;
        }
      }
      write();
    },
  };

  return { state: { creds, keys }, saveCreds: write };
}

export async function loadAuthState(authFile = global.authFile, singleFile = SINGLE_FILE) {
  const singlePath = join(process.cwd(), singleFile);
  const folderPath = join(process.cwd(), authFile);

  if (fs.existsSync(singlePath)) {
    const { state, saveCreds } = await useSingleFileAuthState(singlePath);
    return { state, saveCreds, backend: 'single-file' };
  }

  fs.mkdirSync(folderPath, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(folderPath);
  return { state, saveCreds, backend: 'multi-file' };
}

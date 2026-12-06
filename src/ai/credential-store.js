// File-backed CredentialStore for pi-ai (API keys and OAuth tokens).
// Credentials are saved to auth.json (gitignored).
import fs from 'fs';
import { dirname, join } from 'path';

export function createFileCredentialStore(filePath = join(process.cwd(), 'auth.json')) {  let queue = Promise.resolve();

  const readAll = () => {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      return {};
    }
  };

  const writeAll = (data) => {
    fs.mkdirSync(dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), { mode: 0o600 });
  };

  // Serializes read-modify-write operations.
  const withLock = (task) => {
    const result = queue.then(task, task);
    queue = result.catch(() => {});
    return result;
  };

  return {
    async read(providerId) {
      return readAll()[providerId];
    },

    async list() {
      return Object.entries(readAll()).map(([providerId, credential]) => ({
        providerId,
        type: credential?.type,
      }));
    },

    modify(providerId, fn) {
      return withLock(async () => {
        const data = readAll();
        const current = data[providerId];
        const next = await fn(current);
        if (next === undefined) return current;
        if (next === null) delete data[providerId];
        else data[providerId] = next;
        writeAll(data);
        return next;
      });
    },

    async delete(providerId) {
      return this.modify(providerId, () => null);
    },
  };
}

let sharedStore = null;

// One credential store for the whole process.
export function getCredentialStore() {
  if (!sharedStore) sharedStore = createFileCredentialStore();
  return sharedStore;
}

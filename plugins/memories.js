// Memory management: .memory list | forget <id> | clear
import { clearMemories, forgetMemory, listMemories } from '../src/core/memory.js';

export const command = ['memory', 'memories', 'mem'];
export const tags = ['tools'];

export default async function (m, { conn, args, usedPrefix }) {
  const isGroup = !!m.isGroup;
  const scope = isGroup ? 'chat' : 'user';
  const scopeId = isGroup ? m.chat : m.sender;
  const action = (args[0] || 'list').toLowerCase();

  if (action === 'list') {
    const rows = listMemories({ scope, scopeId });
    const text = rows.length
      ? rows.map((row) => `${row.id}. [${row.type}] ${row.text}`).join('\n')
      : 'No memories saved.';
    return m.reply(`${text}\n\n${usedPrefix}memory forget <id> | ${usedPrefix}memory clear`);
  }

  if (action === 'forget') {
    const id = parseInt(args[1], 10);
    if (!Number.isFinite(id)) return m.reply(`Usage: ${usedPrefix}memory forget <id>`);
    return m.reply(
      forgetMemory(id, { scope, scopeId }) ? `Forgot memory #${id}.` : `No memory #${id}.`,
    );
  }

  if (action === 'clear') {
    const removed = clearMemories({ scope, scopeId });
    return m.reply(`Cleared ${removed} memory record(s).`);
  }

  return m.reply(`Usage: ${usedPrefix}memory list | forget <id> | clear`);
}

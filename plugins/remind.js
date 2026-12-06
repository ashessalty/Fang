// Reminders: `.remind 10m drink water`, `.sched list`, `.sched cancel <id>`
import { addSchedule, cancelSchedule, listSchedules, parseDuration } from '../src/core/scheduler.js';

export const command = ['remind', 'sched', 'schedule'];
export const tags = ['tools'];

export default async function (m, { args, command, isAdmin, isOwner, usedPrefix }) {
  if (command === 'sched' || command === 'schedule') {
    const action = (args[0] || 'list').toLowerCase();

    if (action === 'list') {
      const rows = listSchedules(m.chat);
      const text = rows.length
        ? rows
            .map(
              (row) =>
                `${row.id}. ${row.enabled ? '' : '[done] '}${
                  row.run_at ? new Date(row.run_at).toLocaleString() : row.cron
                } - ${row.prompt}`,
            )
            .join('\n')
        : 'No schedules in this chat.';
      return m.reply(text);
    }

    if (action === 'cancel') {
      const id = parseInt(args[1], 10);
      if (!Number.isFinite(id)) return m.reply(`Usage: ${usedPrefix}sched cancel <id>`);
      return m.reply(cancelSchedule(id, m.chat) ? `Cancelled #${id}.` : `No schedule #${id}.`);
    }

    return m.reply(`Usage: ${usedPrefix}sched list | cancel <id>`);
  }

  // remind
  if (m.isGroup && !isAdmin && !isOwner) {
    return m.reply('Only group admins can create reminders here.');
  }

  const delay = parseDuration(args[0] || '');
  const prompt = args.slice(1).join(' ');
  if (!delay || !prompt) {
    return m.reply(`Usage: ${usedPrefix}remind <time> <text>\nExample: ${usedPrefix}remind 10m stretch`);
  }

  const id = addSchedule({
    chatId: m.chat,
    createdBy: m.sender,
    prompt,
    runAt: Date.now() + delay,
  });

  return m.reply(
    `Reminder #${id} set for ${new Date(Date.now() + delay).toLocaleString()}: ${prompt}`,
  );
}

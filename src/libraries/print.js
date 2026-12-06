// Compact console print for incoming messages.
import chalk from 'chalk';

export default function print(m, conn) {
  if (!m) return;

  const time = new Date().toLocaleTimeString();
  const where = m.isGroup ? `group ${m.chat}` : 'private';
  const who = m.name || m.sender || 'unknown';
  const body = m.text || m.mtype || '';

  console.log(
    chalk.gray(`[${time}]`),
    chalk.cyan(who),
    chalk.gray(`(${where})`),
    chalk.white(body),
  );
}

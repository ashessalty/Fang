// Pairing: `.paircode` (owner) creates a one-time code, `.pair <code>` redeems it.
import { createPairingCode, redeemPairingCode } from '../src/core/pairing.js';

export const command = ['pair', 'paircode'];
export const tags = ['owner', 'general'];

export default async function (m, { args, command, isOwner, usedPrefix }) {
  if (command === 'paircode') {
    if (!isOwner) return m.reply('Only the owner can create pairing codes.');
    const { code, expiresAt } = createPairingCode(m.sender);
    return m.reply(
      `Pairing code: *${code}*\nValid until ${new Date(expiresAt).toLocaleTimeString()}.`,
    );
  }

  const code = args[0];
  if (!code) return m.reply(`Usage: ${usedPrefix}pair <code>`);
  const result = redeemPairingCode(code, m.sender);
  return m.reply(
    result.ok
      ? 'Paired. You now have member access.'
      : `Pairing failed: ${result.error}.`,
  );
}

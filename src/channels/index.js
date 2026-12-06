// Extra chat channels (Telegram, Discord) sharing Fang's AI and memory.
// Enabled by setting FANG_TELEGRAM_TOKEN / FANG_DISCORD_TOKEN.
import { getUserRole } from '../core/roles.js';
import { startDiscord } from './discord.js';
import { startTelegram } from './telegram.js';

async function onMessage(message) {
  const { askFang } = await import('../ai/fang-agent.js');
  const isGroup = message.chatKind !== 'dm';

  try {
    global.conn?.sendPresenceUpdate?.('composing', message.chatId).catch?.(() => {});
    const answer = await askFang(message.chatId, message.text, {
      userId: message.senderId,
      isGroup,
      role: getUserRole(message.senderId),
      senderName: message.senderName,
    });
    if (answer) await message.reply(answer);
  } catch (error) {
    console.error(`[ ${message.channel.toUpperCase()} ] AI failed:`, error?.message || error);
    await message.reply(`Error: ${error?.message || error}`);
  }
}

export async function startChannels() {
  const started = [];
  const telegram = await startTelegram({ onMessage });
  if (telegram) started.push(telegram);
  const discord = await startDiscord({ onMessage });
  if (discord) started.push(discord);
  if (started.length) {
    console.log(`[ CHANNELS ] active: ${started.map((channel) => channel.name).join(', ')}`);
  }
  return started;
}

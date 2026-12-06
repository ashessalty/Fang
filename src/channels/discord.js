// Discord channel via discord.js (loaded lazily; supports v13 and v14).
export async function startDiscord({ onMessage } = {}) {
  const token = process.env.FANG_DISCORD_TOKEN;
  if (!token) return null;

  let discord;
  try {
    discord = await import('discord.js');
  } catch {
    console.warn('[ DISCORD ] discord.js is not installed; channel skipped.');
    return null;
  }

  const { Client } = discord;
  const flags = discord.GatewayIntentBits || discord.Intents?.FLAGS;
  const intents = discord.GatewayIntentBits
    ? [
        flags.Guilds,
        flags.GuildMessages,
        flags.MessageContent,
        flags.DirectMessages,
      ].filter(Boolean)
    : [flags.GUILDS, flags.GUILD_MESSAGES, flags.MESSAGE_CONTENT, flags.DIRECT_MESSAGES].filter(
        Boolean,
      );

  const client = new Client({ intents });

  client.on('messageCreate', async (message) => {
    if (message.author?.bot || !message.content) return;
    await onMessage?.({
      channel: 'discord',
      chatId: `dc:${message.channelId}`,
      chatKind: message.guild ? 'group' : 'dm',
      senderId: `dc:${message.author.id}`,
      senderName: message.author.username,
      text: message.content,
      timestamp: message.createdTimestamp,
      reply: (text) => message.channel.send(text).catch(() => {}),
    });
  });

  client.login(token).catch((error) => {
    console.error('[ DISCORD ] login failed:', error?.message || error);
  });

  return { name: 'discord', stop: () => client.destroy() };
}

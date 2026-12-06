// Telegram channel over the Bot HTTP API (long polling, no dependency).
export async function startTelegram({ onMessage } = {}) {
  const token = process.env.FANG_TELEGRAM_TOKEN;
  if (!token) return null;

  const base = `https://api.telegram.org/bot${token}`;
  let offset = 0;
  let running = true;

  const send = async (chatId, text) => {
    try {
      await fetch(`${base}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
    } catch (error) {
      console.error('[ TELEGRAM ] send failed:', error?.message || error);
    }
  };

  (async () => {
    while (running) {
      try {
        const response = await fetch(`${base}/getUpdates?timeout=30&offset=${offset}`);
        const payload = await response.json();
        for (const update of payload.result || []) {
          offset = update.update_id + 1;
          const msg = update.message;
          if (!msg?.text || msg.from?.is_bot) continue;
          await onMessage?.({
            channel: 'telegram',
            chatId: `tg:${msg.chat.id}`,
            chatKind: msg.chat.type === 'private' ? 'dm' : 'group',
            senderId: `tg:${msg.from.id}`,
            senderName: [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' '),
            text: msg.text,
            timestamp: (msg.date || 0) * 1000,
            reply: (text) => send(msg.chat.id, text),
          });
        }
      } catch (error) {
        console.error('[ TELEGRAM ] poll failed:', error?.message || error);
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
  })();

  return { name: 'telegram', stop: () => { running = false; } };
}

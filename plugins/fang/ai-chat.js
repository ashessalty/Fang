// Fang AI chat: replies through pi-ai + pi-agent-core.
// Commands: .ai <message>, .ask <message>, .fang <message>
// Auto-reply in private chats when FANG_AI_AUTO_REPLY=true.
import { askFang } from '../src/ai/fang-agent.js';

export const command = ['ai', 'ask', 'fang'];
export const tags = ['ai'];

export default async function (m, { conn, text, usedPrefix, command }) {
  if (!text) return m.reply(`Usage: ${usedPrefix}${command} <message>`);

  try {
    await conn.sendPresenceUpdate('composing', m.chat).catch(() => {});
    const answer = await askFang(m.chat, text);
    return m.reply(answer || 'No response.');
  } catch (error) {
    console.error('[ AI ]', error);
    return m.reply(`AI error: ${error?.message || error}`);
  }
}

// Optional automatic replies in private chats (off by default).
export async function all(m) {
  if (!global.aiAutoReply) return;
  if (m.fromMe || m.isGroup || !m.text) return;
  if (global.prefix?.test?.(m.text)) return;

  try {
    const answer = await askFang(m.chat, m.text);
    if (answer) await m.reply(answer);
  } catch (error) {
    console.error('[ AI ] auto-reply failed:', error);
  }
}

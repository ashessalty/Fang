// Minimal in-memory message store.
const store = {
  conn: null,
  messages: {},

  bind(conn) {
    this.conn = conn;
    conn.ev.on('messages.upsert', ({ messages }) => {
      for (const msg of messages || []) {
        const jid = msg.key?.remoteJid;
        const id = msg.key?.id;
        if (!jid || !id) continue;
        const chat = (this.messages[jid] ||= {});
        chat[id] = msg;
        const ids = Object.keys(chat);
        if (ids.length > 40) {
          for (const old of ids.slice(0, ids.length - 30)) delete chat[old];
        }
      }
    });
  },

  async loadMessage(jid, id) {
    return this.messages[jid]?.[id] || this.conn?.chats?.[jid]?.messages?.[id] || null;
  },
};

export default store;

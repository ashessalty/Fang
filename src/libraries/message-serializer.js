// Message serialization: smsg() and the WebMessageInfo prototype getters.
// Adapted from TheMystic-Bot-MD (c) BrunoSobrino - GPL-3.0-or-later
// LID handling based on the BrunoSobrino / ReyEndymion fixes.
import * as baileys from 'baileys';
import { nullish } from './functions.js';

const { proto, areJidsSameUser, extractMessageContent } = baileys;
const MediaType = [
  'imageMessage',
  'videoMessage',
  'audioMessage',
  'stickerMessage',
  'documentMessage',
];

const safeEndsWith = (str, suffix) => typeof str === 'string' && str.endsWith(suffix);

const safeDecodeJid = (jid, conn) => {
  try {
    if (!jid || typeof jid !== 'string') return '';
    return conn?.decodeJid?.(jid) || jid;
  } catch {
    return '';
  }
};

/**
 * Serialize a raw message, so it is easier to manipulate.
 * @param {ReturnType<typeof import('./simple.js').makeWASocket>} conn
 * @param {import('baileys').proto.WebMessageInfo} m
 */
export function smsg(conn, m) {
  if (!m) return m;
  const M = proto.WebMessageInfo;

  try {
    m = M.fromObject(m);
    m.conn = conn;

    // LID: normalize @lid chat JIDs to the real phone-number JID when known.
    try {
      const rawRemote = m.key?.remoteJid;
      if (rawRemote && typeof rawRemote === 'string' && rawRemote.endsWith('@lid')) {
        const resolved = conn?.resolveUser?.(rawRemote)?.jid;
        if (resolved && resolved !== rawRemote) {
          if (!m.key.remoteJidAlt) m.key.remoteJidAlt = rawRemote;
          m.key.remoteJid = resolved;
        }
      }
    } catch {}

    // WhatsApp Web sometimes prefixes text with invisible characters,
    // which breaks the command prefix match at index 0.
    try {
      const rawText = m.text;
      if (typeof rawText === 'string' && rawText) {
        const cleaned = rawText.replace(/^[\u200B-\u200F\uFEFF\u2060]+/, '');
        if (cleaned !== rawText) m.text = cleaned;
      }
    } catch {}

    let protocolMessageKey;
    if (m.message) {
      if (m.mtype == 'protocolMessage' && m.msg?.key) {
        protocolMessageKey = m.msg.key;
        if (protocolMessageKey.remoteJid === 'status@broadcast') {
          protocolMessageKey.remoteJid = m.chat || '';
        }
        if (!protocolMessageKey.participant || protocolMessageKey.participant === 'status_me') {
          protocolMessageKey.participant = typeof m.sender === 'string' ? m.sender : '';
        }
        const decodedParticipant = conn?.decodeJid?.(protocolMessageKey.participant) || '';
        protocolMessageKey.fromMe = decodedParticipant === (conn?.user?.id || '');
        if (!protocolMessageKey.fromMe && protocolMessageKey.remoteJid === (conn?.user?.id || '')) {
          protocolMessageKey.remoteJid = typeof m.sender === 'string' ? m.sender : '';
        }
      }
      if (m.quoted && !m.quoted.mediaMessage) delete m.quoted.download;
    }
    if (!m.mediaMessage) delete m.download;

    if (protocolMessageKey && m.mtype == 'protocolMessage') {
      try {
        conn.ev.emit('message.delete', protocolMessageKey);
      } catch (error) {
        console.error('Error emitting message.delete:', error);
      }
    }

    return m;
  } catch (error) {
    console.error('Error in smsg:', error);
    return m;
  }
}

/**
 * Adds the message getters (chat, sender, text, quoted...) to
 * proto.WebMessageInfo.prototype. Call once at startup.
 */
export function serialize() {
  return Object.defineProperties(proto.WebMessageInfo.prototype, {
    conn: {
      value: undefined,
      enumerable: false,
      writable: true,
    },
    id: {
      get() {
        try {
          return this.key?.id || '';
        } catch {
          return '';
        }
      },
      enumerable: true,
    },
    isBaileys: {
      get() {
        try {
          const userId = this.conn?.user?.id || '';
          const sender = this.sender || '';
          const messageId = this.id || '';
          const isFromBot = this?.fromMe || areJidsSameUser(userId, sender);
          const knownPrefixes = [
            'NJX-',
            'Lyru-',
            'META-',
            'EvoGlobalBot-',
            'FizzxyTheGreat-',
            'BAE5',
            '3EB0',
            'B24E',
            '8SCO',
            'SUKI',
          ];
          const hasKnownPrefix = knownPrefixes.some((prefix) => messageId.startsWith(prefix));
          // WhatsApp Web also generates 3EB0 ids for user messages, so a
          // known prefix only counts if the bot itself sent the message.
          return hasKnownPrefix && isFromBot;
        } catch {
          return false;
        }
      },
      enumerable: true,
    },
    chat: {
      get() {
        try {
          const senderKeyDistributionMessage = this.message?.senderKeyDistributionMessage?.groupId;
          const rawJid =
            this.key?.remoteJid ||
            (senderKeyDistributionMessage && senderKeyDistributionMessage !== 'status@broadcast') ||
            '';
          const decoded = safeDecodeJid(rawJid, this.conn);
          if (decoded && decoded.endsWith('@lid')) {
            const resolved = this.conn?.resolveUser?.(decoded)?.jid;
            if (resolved) return resolved;
          }
          return decoded;
        } catch {
          return '';
        }
      },
      enumerable: true,
    },
    isGroup: {
      get() {
        try {
          return safeEndsWith(this.chat, '@g.us');
        } catch {
          return false;
        }
      },
      enumerable: true,
    },
    sender: {
      get() {
        // In groups the sender may arrive as a LID: prefer the real number
        // from the message key (participantAlt / remoteJidAlt), then resolve.
        const raw =
          (this.key?.fromMe && this.conn?.user.id) ||
          this.key?.participantAlt ||
          this.key?.remoteJidAlt ||
          this.participant ||
          this.key.participant ||
          this.chat ||
          '';
        const decoded = this.conn?.decodeJid(raw);
        if (decoded && decoded.endsWith('@lid')) {
          const resolved = this.conn?.resolveUser?.(decoded)?.jid;
          if (resolved) return resolved;
        }
        return decoded;
      },
      enumerable: true,
    },
    fromMe: {
      get() {
        try {
          const userId = this.conn?.user?.jid || '';
          const sender = this.sender || '';
          return this.key?.fromMe || areJidsSameUser(userId, sender) || false;
        } catch {
          return false;
        }
      },
      enumerable: true,
    },
    mtype: {
      get() {
        try {
          if (!this.message) return '';
          const type = Object.keys(this.message);
          if (!['senderKeyDistributionMessage', 'messageContextInfo'].includes(type[0])) {
            return type[0];
          }
          if (type.length >= 3 && type[1] !== 'messageContextInfo') return type[1];
          return type[type.length - 1];
        } catch {
          return '';
        }
      },
      enumerable: true,
    },
    msg: {
      get() {
        try {
          if (!this.message) return null;
          return this.message[this.mtype] || null;
        } catch {
          return null;
        }
      },
      enumerable: true,
    },
    mediaMessage: {
      get() {
        try {
          if (!this.message) return null;
          const Message =
            (this.msg?.url || this.msg?.directPath
              ? { ...this.message }
              : extractMessageContent(this.message)) || null;
          if (!Message) return null;
          const mtype = Object.keys(Message)[0];
          return MediaType.includes(mtype) ? Message : null;
        } catch {
          return null;
        }
      },
      enumerable: true,
    },
    mediaType: {
      get() {
        try {
          const message = this.mediaMessage;
          if (!message) return null;
          return Object.keys(message)[0];
        } catch {
          return null;
        }
      },
      enumerable: true,
    },
    _text: {
      value: null,
      writable: true,
      enumerable: true,
    },
    text: {
      get() {
        try {
          const msg = this.msg;
          const text =
            (typeof msg === 'string' ? msg : msg?.text) ||
            msg?.caption ||
            msg?.contentText ||
            '';
          if (typeof this._text === 'string') return this._text;
          if (typeof text === 'string') return text;
          return (
            text?.selectedDisplayText ||
            text?.hydratedTemplate?.hydratedContentText ||
            text ||
            ''
          );
        } catch {
          return '';
        }
      },
      set(str) {
        this._text = str;
      },
      enumerable: true,
    },
    mentionedJid: {
      get() {
        try {
          const mentioned =
            this.conn.parseMention(this.text).length > 0
              ? this.conn.parseMention(this.text)
              : this.msg?.contextInfo?.mentionedJid || [];
          const groupChatId = this.chat?.endsWith('@g.us') ? this.chat : null;

          const processJid = (user) => {
            try {
              if (user && typeof user === 'object') user = user.lid || user.jid || user.id || '';
              if (typeof user === 'string' && user.includes('@lid') && groupChatId) {
                return String.prototype.resolveLidToRealJid.call(user, groupChatId, this.conn);
              }
              return Promise.resolve(user);
            } catch {
              return Promise.resolve(user);
            }
          };

          return Promise.all(mentioned.map(processJid))
            .then((jids) => jids.filter((jid) => jid && typeof jid === 'string'))
            .catch(() => []);
        } catch {
          return Promise.resolve([]);
        }
      },
      enumerable: true,
    },
    name: {
      get() {
        try {
          if (!nullish(this.pushName) && this.pushName) return this.pushName;
          const sender = this.sender;
          return sender ? this.conn?.getName?.(sender) : '';
        } catch {
          return '';
        }
      },
      enumerable: true,
    },
    download: {
      value(saveToFile = false) {
        try {
          const mtype = this.mediaType;
          return this.conn?.downloadM?.(
            this.mediaMessage?.[mtype],
            mtype?.replace(/message/i, ''),
            saveToFile,
          );
        } catch (error) {
          return Promise.reject(error);
        }
      },
      enumerable: true,
      configurable: true,
    },
    reply: {
      value(text, chatId, options) {
        try {
          return this.conn?.reply?.(chatId ? chatId : this.chat, text, this, options);
        } catch (error) {
          return Promise.reject(error);
        }
      },
      enumerable: true,
    },
    copy: {
      value() {
        try {
          const M = proto.WebMessageInfo;
          return smsg(this.conn, M.fromObject(M.toObject(this)));
        } catch {
          return null;
        }
      },
      enumerable: true,
    },
    forward: {
      value(jid, force = false, options = {}) {
        try {
          return this.conn?.sendMessage?.(jid, { forward: this, force, ...options }, { ...options });
        } catch (error) {
          return Promise.reject(error);
        }
      },
      enumerable: true,
    },
    copyNForward: {
      value(jid, forceForward = false, options = {}) {
        try {
          return this.conn?.copyNForward?.(jid, this, forceForward, options);
        } catch (error) {
          return Promise.reject(error);
        }
      },
      enumerable: true,
    },
    cMod: {
      value(jid, text = '', sender = this.sender, options = {}) {
        try {
          return this.conn?.cMod?.(jid, this, text, sender, options);
        } catch (error) {
          return Promise.reject(error);
        }
      },
      enumerable: true,
    },
    getQuotedObj: {
      value() {
        try {
          if (!this.quoted?.id) return null;
          const q = proto.WebMessageInfo.fromObject(
            this.conn?.loadMessage?.(this.quoted.id) || this.quoted.vM || {},
          );
          return smsg(this.conn, q);
        } catch {
          return null;
        }
      },
      enumerable: true,
    },
    getQuotedMessage: {
      get() {
        return this.getQuotedObj;
      },
      enumerable: true,
    },
    delete: {
      value() {
        try {
          return this.conn?.sendMessage?.(this.chat, { delete: this.key });
        } catch (error) {
          return Promise.reject(error);
        }
      },
      enumerable: true,
    },
    quoted: {
      get() {
        try {
          const self = this;
          const msg = self.msg;
          const contextInfo = msg?.contextInfo;
          const quoted = contextInfo?.quotedMessage;
          if (!msg || !contextInfo || !quoted) return null;

          const type = Object.keys(quoted)[0];
          const q = quoted[type];
          const text = typeof q === 'string' ? q : q?.text || '';

          return Object.defineProperties(
            JSON.parse(JSON.stringify(typeof q === 'string' ? { text: q } : q || {})),
            {
              mtype: {
                get() {
                  return type;
                },
                enumerable: true,
              },
              mediaMessage: {
                get() {
                  const Message =
                    (q?.url || q?.directPath
                      ? { ...quoted }
                      : extractMessageContent(quoted)) || null;
                  if (!Message) return null;
                  const mtype = Object.keys(Message)[0];
                  return MediaType.includes(mtype) ? Message : null;
                },
                enumerable: true,
              },
              mediaType: {
                get() {
                  const message = this.mediaMessage;
                  if (!message) return null;
                  return Object.keys(message)[0];
                },
                enumerable: true,
              },
              id: {
                get() {
                  return contextInfo.stanzaId || '';
                },
                enumerable: true,
              },
              chat: {
                get() {
                  return contextInfo.remoteJid || self.chat || '';
                },
                enumerable: true,
              },
              isBaileys: {
                get() {
                  const userId = self.conn?.user?.id || '';
                  const sender = this.sender || '';
                  const messageId = this.id || '';
                  const isFromBot = this?.fromMe || areJidsSameUser(userId, sender);
                  const knownPrefixes = [
                    'NJX-',
                    'Lyru-',
                    'META-',
                    'EvoGlobalBot-',
                    'FizzxyTheGreat-',
                    'BAE5',
                    '3EB0',
                    'B24E',
                    '8SCO',
                    'SUKI',
                  ];
                  return knownPrefixes.some((p) => messageId.startsWith(p)) && isFromBot;
                },
                enumerable: true,
              },
              sender: {
                get() {
                  try {
                    const rawParticipant = contextInfo.participant;
                    if (!rawParticipant) {
                      const isFromMe =
                        self.key?.fromMe ||
                        areJidsSameUser(this.chat, self.conn?.user?.id || '');
                      return isFromMe ? safeDecodeJid(self.conn?.user?.id, self.conn) : this.chat;
                    }
                    const parsedJid = safeDecodeJid(rawParticipant, self.conn);
                    if (parsedJid && parsedJid.includes('@lid')) {
                      const groupChatId = this.chat?.endsWith('@g.us') ? this.chat : null;
                      if (groupChatId) {
                        return String.prototype.resolveLidToRealJid.call(
                          parsedJid,
                          groupChatId,
                          self.conn,
                        );
                      }
                    }
                    return parsedJid;
                  } catch {
                    return '';
                  }
                },
                enumerable: true,
              },
              fromMe: {
                get() {
                  const sender = this.sender || '';
                  const userJid = self.conn?.user?.jid || '';
                  return areJidsSameUser(sender, userJid);
                },
                enumerable: true,
              },
              text: {
                get() {
                  return (
                    text ||
                    this.caption ||
                    this.contentText ||
                    this.selectedDisplayText ||
                    ''
                  );
                },
                enumerable: true,
              },
              mentionedJid: {
                get() {
                  return q?.contextInfo?.mentionedJid || [];
                },
                enumerable: true,
              },
              name: {
                get() {
                  const sender = this.sender;
                  return sender ? self.conn?.getName?.(sender) : null;
                },
                enumerable: true,
              },
              vM: {
                get() {
                  return proto.WebMessageInfo.fromObject({
                    key: {
                      fromMe: this.fromMe,
                      remoteJid: this.chat,
                      id: this.id,
                    },
                    message: quoted,
                    ...(self.isGroup ? { participant: this.sender } : {}),
                  });
                },
                enumerable: true,
              },
              fakeObj: {
                get() {
                  return this.vM;
                },
                enumerable: true,
              },
              download: {
                value(saveToFile = false) {
                  const mtype = this.mediaType;
                  return self.conn?.downloadM?.(
                    this.mediaMessage?.[mtype],
                    mtype?.replace(/message/i, ''),
                    saveToFile,
                  );
                },
                enumerable: true,
                configurable: true,
              },
              reply: {
                value(text, chatId, options) {
                  return self.conn?.reply?.(chatId ? chatId : this.chat, text, this.vM, options);
                },
                enumerable: true,
              },
              copy: {
                value() {
                  const M = proto.WebMessageInfo;
                  return smsg(self.conn, M.fromObject(M.toObject(this.vM)));
                },
                enumerable: true,
              },
              forward: {
                value(jid, force = false, options) {
                  return self.conn?.sendMessage?.(
                    jid,
                    { forward: this.vM, force, ...options },
                    { ...options },
                  );
                },
                enumerable: true,
              },
              copyNForward: {
                value(jid, forceForward = false, options) {
                  return self.conn?.copyNForward?.(jid, this.vM, forceForward, options);
                },
                enumerable: true,
              },
              cMod: {
                value(jid, text = '', sender = this.sender, options = {}) {
                  return self.conn?.cMod?.(jid, this.vM, text, sender, options);
                },
                enumerable: true,
              },
              delete: {
                value() {
                  return self.conn?.sendMessage?.(this.chat, { delete: this.vM.key });
                },
                enumerable: true,
              },
            },
          );
        } catch {
          return null;
        }
      },
      enumerable: true,
    },
  });
}

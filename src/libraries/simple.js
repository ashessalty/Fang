// Fang Baileys socket wrapper: extra socket helpers + message serialization.
// Adapted from TheMystic-Bot-MD (c) BrunoSobrino - GPL-3.0-or-later
// LID resolution by https://github.com/ReyEndymion/ani_mx_scans-md
import path from 'path';
import { randomBytes } from 'crypto';
import chalk from 'chalk';
import fetch from 'node-fetch';
import PhoneNumber from 'awesome-phonenumber';
import fs from 'fs';
import { fileTypeFromBuffer } from 'file-type';
import { format } from 'util';
import { fileURLToPath } from 'url';
import store from './store.js';
import { createFakeQuoted } from './fake-messages.js';
import { buttonsEnabled } from './buttons-config.js';
import { toAudio } from './converter.js';
import { nullish } from './functions.js';
import { serialize, smsg } from './message-serializer.js';
import { protoType } from './proto-utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const {
  default: _makeWaSocket,
  proto,
  downloadContentFromMessage,
  jidDecode,
  areJidsSameUser,
  generateForwardMessageContent,
  generateWAMessageFromContent,
  WAMessageStubType,
  extractMessageContent,
  prepareWAMessageMedia,
  WA_DEFAULT_EPHEMERAL,
} = await import('baileys');

export { serialize, smsg, protoType };

// Renders interactive button messages as plain text when buttons are disabled.
function renderButtonMessagesAsText(messages) {
  const parts = [];

  for (const msg of Array.isArray(messages) ? messages : []) {
    if (!Array.isArray(msg)) continue;
    const [text = '', footer = '', _buffer, buttons, copy, urls, list] = msg;
    const lines = [];

    if (text) lines.push(String(text));
    if (footer) lines.push(String(footer));

    if (Array.isArray(buttons)) {
      for (const btn of buttons) {
        if (!Array.isArray(btn)) continue;
        const [label, id] = btn;
        if (label !== undefined && id !== undefined) lines.push(`• ${label}: reply with\n${id}`);
        else if (label !== undefined) lines.push(`• ${label}`);
      }
    }

    const copies = Array.isArray(copy)
      ? copy
      : copy !== undefined && copy !== null && copy !== ''
        ? [copy]
        : [];
    for (const c of copies) {
      const code = Array.isArray(c) ? c[0] : c;
      if (code !== undefined && code !== null && code !== '') lines.push(`📋 ${code}`);
    }

    if (Array.isArray(urls)) {
      for (const u of urls) {
        if (!Array.isArray(u)) continue;
        const [label, url] = u;
        if (url) lines.push(`• ${label || url}: ${url}`);
        else if (label) lines.push(`• ${label}`);
      }
    }

    if (Array.isArray(list)) {
      for (const l of list) {
        if (!Array.isArray(l)) continue;
        const [title, sections] = l;
        if (title) lines.push(String(title));
        if (!Array.isArray(sections)) continue;
        for (const section of sections) {
          if (!section || typeof section !== 'object') continue;
          if (section.title) lines.push(String(section.title));
          if (!Array.isArray(section.rows)) continue;
          for (const row of section.rows) {
            if (!row || typeof row !== 'object') continue;
            const description = row.description ? ` - ${row.description}` : '';
            if (row.id !== undefined) {
              lines.push(`• ${row.title || row.id}${description}: reply with\n${row.id}`);
            } else if (row.title) {
              lines.push(`• ${row.title}${description}`);
            }
          }
        }
      }
    }

    if (lines.length) parts.push(lines.join('\n'));
  }

  return parts.join('\n\n');
}

export function makeWASocket(connectionOptions, options = {}) {
  if (global.opts?.legacy) {
    throw new Error('The --legacy option no longer exists in Baileys 7. Start without --legacy.');
  }

  const conn = _makeWaSocket(connectionOptions);

  // Voice notes (ptt) must be Opus/OGG. Any ptt audio that is not Opus is
  // converted here once; on failure it is sent as a normal audio message.
  const _sendMessage = conn.sendMessage.bind(conn);
  const _pttCache = new Map();

  const _toPTTAudio = async (audio) => {
    let buffer = null;
    let cacheKey = null;

    const readLocalFile = (filePath) => {
      const stat = fs.statSync(filePath);
      cacheKey = `${filePath}:${stat.size}:${stat.mtimeMs}`;
      if (_pttCache.has(cacheKey)) return _pttCache.get(cacheKey);
      buffer = fs.readFileSync(filePath);
      return null;
    };

    try {
      if (Buffer.isBuffer(audio)) {
        buffer = audio;
      } else if (typeof audio === 'string') {
        if (/^https?:\/\//i.test(audio)) return null;
        const cached = readLocalFile(audio);
        if (cached) return cached;
      } else if (audio && typeof audio.url === 'string') {
        if (/^https?:\/\//i.test(audio.url)) return null;
        const cached = readLocalFile(audio.url);
        if (cached) return cached;
      } else {
        return null;
      }

      const converted = await toAudio(buffer, 'ogg');
      const data = converted.data;
      await converted.delete().catch(() => {});

      if (cacheKey) {
        if (_pttCache.size >= 100) _pttCache.clear();
        _pttCache.set(cacheKey, data);
      }
      return data;
    } catch {
      return null;
    }
  };

  conn.sendMessage = async (jid, content, options) => {
    try {
      if (content && typeof content === 'object' && content.audio && content.ptt) {
        const mime = String(content.mimetype || '');
        const url = typeof content.audio === 'string' ? content.audio : content.audio?.url;
        const isOpus =
          /opus|ogg/i.test(mime) || (typeof url === 'string' && /\.(opus|ogg)$/i.test(url));
        if (!isOpus) {
          const opus = await _toPTTAudio(content.audio);
          content = opus
            ? { ...content, audio: opus, mimetype: 'audio/ogg; codecs=opus' }
            : { ...content, ptt: false };
        }
      }
    } catch {
      try {
        content = { ...content, ptt: false };
      } catch {}
    }
    return _sendMessage(jid, content, options);
  };

  const sock = Object.defineProperties(conn, {
    chats: {
      value: { ...(options.chats || {}) },
      writable: true,
    },
    resolveUser: {
      /**
       * Resolves a JID / LID pair using the synchronous LID mapping cache.
       * @returns {{jid: string|null, lid: string|null, id: string, pn: string|null, type: 'jid'|'lid'|'unknown'}}
       */
      value(id) {
        if (!id || typeof id !== 'string') {
          return { jid: null, lid: null, id: null, pn: null, type: 'unknown' };
        }
        const [value, domain] = id.split('@');
        const mapping = conn.signalRepository?.lidMapping;
        const fromCache = (key) => mapping?.mappingCache?.get?.(key) ?? null;

        if (domain === 's.whatsapp.net') {
          // getLIDForPN is async in Baileys 7: only the sync cache is used here.
          const lid = fromCache(`pn:${value}`);
          return { jid: id, lid: lid ? `${lid}@lid` : null, id: value, pn: value, type: 'jid' };
        }
        if (domain === 'lid') {
          // getPNForLID is async in Baileys 7: only the sync cache is used here.
          const pn = fromCache(`lid:${value}`);
          return {
            jid: pn ? `${pn}@s.whatsapp.net` : null,
            lid: id,
            id: value,
            pn: pn || null,
            type: 'lid',
          };
        }
        return { jid: id, lid: null, id: value, pn: null, type: 'unknown' };
      },
    },
    decodeJid: {
      value(jid) {
        if (!jid || typeof jid !== 'string') return (!nullish(jid) && jid) || null;
        if (typeof jid.decodeJid === 'function') return jid.decodeJid();
        if (/:\d+@/gi.test(jid)) {
          const decode = jidDecode(jid) || {};
          return ((decode.user && decode.server && `${decode.user}@${decode.server}`) || jid).trim();
        }
        return jid.trim();
      },
    },
    logger: {
      get() {
        const tag = (label, color) =>
          `${chalk.bold(color(label))} [${chalk.white(new Date().toUTCString())}]:`;
        return {
          info: (...args) => console.log(tag('INFO ', chalk.bgRgb(51, 204, 51)), chalk.cyan(format(...args))),
          error: (...args) => console.log(tag('ERROR ', chalk.bgRgb(247, 38, 33)), chalk.rgb(255, 38, 0)(format(...args))),
          warn: (...args) => console.log(tag('WARNING ', chalk.bgRgb(255, 153, 0)), chalk.redBright(format(...args))),
          trace: (...args) => console.log(chalk.grey('TRACE '), `[${new Date().toUTCString()}]:`, chalk.white(format(...args))),
          debug: (...args) => console.log(tag('DEBUG ', chalk.bgRgb(66, 167, 245)), chalk.white(format(...args))),
        };
      },
      enumerable: true,
    },
    sendNyanCat: {
      async value(jid, text = '', buffer, title, body, url, quoted, options) {
        if (buffer) {
          try {
            const file = await conn.getFile(buffer);
            buffer = file.data;
          } catch {}
        }
        const prep = generateWAMessageFromContent(
          jid,
          {
            extendedTextMessage: {
              text,
              contextInfo: {
                externalAdReply: { title, body, thumbnail: buffer, sourceUrl: url },
                mentionedJid: await conn.parseMention(text),
              },
            },
          },
          { quoted },
        );
        return conn.relayMessage(jid, prep.message, { messageId: prep.key.id });
      },
    },
    sendPayment: {
      async value(jid, amount, text, quoted, options) {
        return conn.relayMessage(
          jid,
          {
            requestPaymentMessage: {
              currencyCodeIso4217: 'PEN',
              amount1000: amount,
              requestFrom: null,
              noteMessage: {
                extendedTextMessage: {
                  text,
                  contextInfo: {
                    externalAdReply: { showAdAttribution: true },
                    mentionedJid: conn.parseMention(text),
                  },
                },
              },
            },
          },
          {},
        );
      },
    },
    getFile: {
      /**
       * Fetch any input (buffer, URL, data URI, path) as a file descriptor.
       */
      async value(PATH, saveToFile = false) {
        if (!PATH) {
          return {
            res: null,
            filename: null,
            mime: 'application/octet-stream',
            ext: 'bin',
            data: Buffer.alloc(0),
            deleteFile: () => {},
          };
        }

        let res;
        let filename;

        const data = Buffer.isBuffer(PATH)
          ? PATH
          : PATH instanceof ArrayBuffer
            ? PATH.toBuffer()
            : /^data:.*?\/.*?;base64,/i.test(PATH)
              ? Buffer.from(PATH.split(',')[1], 'base64')
              : /^https?:\/\//.test(PATH)
                ? Buffer.from(await (res = await fetch(PATH)).arrayBuffer())
                : typeof PATH === 'string' && fs.existsSync(PATH)
                  ? ((filename = PATH), fs.readFileSync(PATH))
                  : typeof PATH === 'string'
                    ? PATH
                    : Buffer.alloc(0);

        if (!Buffer.isBuffer(data)) throw new TypeError('Result is not a buffer');

        const detected = (await fileTypeFromBuffer(data)) || {
          mime: 'application/octet-stream',
          ext: 'bin',
        };

        if (data && saveToFile && !filename) {
          filename = path.join(__dirname, '../tmp/' + new Date() * 1 + '.' + detected.ext);
          await fs.promises.writeFile(filename, data);
        }

        return {
          res,
          filename,
          ...detected,
          data,
          deleteFile() {
            return filename && fs.promises.unlink(filename);
          },
        };
      },
      enumerable: true,
    },
    waitEvent: {
      value(eventName, is = () => true, maxTries = 25) {
        return new Promise((resolve, reject) => {
          let tries = 0;
          const on = (...args) => {
            if (++tries > maxTries) reject(new Error('Max tries reached'));
            else if (is()) {
              conn.ev.off(eventName, on);
              resolve(...args);
            }
          };
          conn.ev.on(eventName, on);
        });
      },
    },
    relayWAMessage: {
      async value(message) {
        if (message.message.audioMessage) {
          await conn.sendPresenceUpdate('recording', message.key.remoteJid);
        } else {
          await conn.sendPresenceUpdate('composing', message.key.remoteJid);
        }
        const sent = await conn.relayMessage(message.key.remoteJid, message.message, {
          messageId: message.key.id,
        });
        conn.ev.emit('messages.upsert', { messages: [message], type: 'append' });
        return sent;
      },
    },
    sendFile: {
      async value(jid, filePath, filename = '', caption = '', quoted, ptt = false, options = {}) {
        const type = await conn.getFile(filePath, true);
        let { data: file, filename: pathFile } = type;

        const opt = {};
        if (quoted) opt.quoted = quoted;

        let mtype = '';
        let mimetype = options.mimetype || type.mime;

        if (/webp/.test(type.mime) || (/image/.test(type.mime) && options.asSticker)) {
          mtype = 'sticker';
        } else if (/image/.test(type.mime) || (/webp/.test(type.mime) && options.asImage)) {
          mtype = 'image';
        } else if (/video/.test(type.mime)) {
          mtype = 'video';
        } else if (/audio/.test(type.mime)) {
          const convert = await toAudio(file, 'mp3');
          file = convert.data;
          pathFile = convert.filename;
          mtype = 'audio';
          mimetype = options.mimetype || 'audio/mpeg';
        } else {
          mtype = 'document';
        }

        if (options.asDocument) mtype = 'document';

        delete options.asSticker;
        delete options.asLocation;
        delete options.asVideo;
        delete options.asDocument;
        delete options.asImage;

        const message = {
          ...options,
          caption,
          ptt,
          [mtype]: { url: pathFile },
          mimetype,
          fileName: filename || path.basename(pathFile || ''),
        };

        let m;
        try {
          m = await conn.sendMessage(jid, message, { ...opt, ...options });
        } catch (error) {
          console.error(error);
          m = null;
        } finally {
          if (!m) {
            m = await conn.sendMessage(jid, { ...message, [mtype]: file }, { ...opt, ...options });
          }
          file = null;
          return m;
        }
      },
      enumerable: true,
    },
    sendContact: {
      async value(jid, data, quoted, options = {}) {
        if (!Array.isArray(data[0]) && typeof data[0] === 'string') data = [data];

        const contacts = [];
        for (let [number, name] of data) {
          number = number.replace(/[^0-9]/g, '');
          const njid = number + '@s.whatsapp.net';
          const biz = (await conn.getBusinessProfile(njid).catch(() => null)) || {};

          const vcard = `
BEGIN:VCARD
VERSION:3.0
N:;${name.replace(/\n/g, '\\n')};;;
FN:${name.replace(/\n/g, '\\n')}
TEL;type=CELL;type=VOICE;waid=${number}:${PhoneNumber('+' + number).getNumber('international')}${
            biz.description
              ? `
X-WA-BIZ-NAME:${(conn.chats[njid]?.vname || conn.getName(njid) || name).replace(/\n/, '\\n')}
X-WA-BIZ-DESCRIPTION:${biz.description.replace(/\n/g, '\\n')}
`.trim()
              : ''
          }
END:VCARD
          `.trim();

          contacts.push({ vcard, displayName: name });
        }

        return conn.sendMessage(
          jid,
          {
            ...options,
            contacts: {
              ...options,
              displayName:
                (contacts.length >= 2 ? `${contacts.length} contacts` : contacts[0].displayName) ||
                null,
              contacts,
            },
          },
          { quoted, ...options },
        );
      },
      enumerable: true,
    },
    reply: {
      value(jid, text = '', quoted, options) {
        return Buffer.isBuffer(text)
          ? conn.sendFile(jid, text, 'file', '', quoted, false, options)
          : conn.sendMessage(jid, { ...options, text }, { quoted, ...options });
      },
    },
    sendButtonMessages: {
      async value(jid, messages, quoted, options) {
        if (!buttonsEnabled()) {
          const text = renderButtonMessagesAsText(messages);
          if (text) await conn.sendMessage(jid, { text }, { quoted, ...options });
          return;
        }
        if (messages.length > 1) {
          await conn.sendCarousel(jid, messages, quoted, options);
        } else {
          await conn.sendNCarousel(jid, ...messages[0], quoted, options);
        }
      },
    },
    sendNCarousel: {
      async value(
        jid,
        text = '',
        footer = '',
        buffer,
        buttons = [],
        copy,
        urls,
        list,
        quoted,
        options = {},
      ) {
        let img;
        let video;

        if (buffer) {
          if (/^https?:\/\//i.test(buffer)) {
            try {
              const response = await fetch(buffer);
              const contentType = response.headers.get('content-type');
              if (/^image\//i.test(contentType)) {
                img = await prepareWAMessageMedia(
                  { image: { url: buffer } },
                  { upload: conn.waUploadToServer, ...options },
                );
              } else if (/^video\//i.test(contentType)) {
                video = await prepareWAMessageMedia(
                  { video: { url: buffer } },
                  { upload: conn.waUploadToServer, ...options },
                );
              }
            } catch (error) {
              console.error('Failed to get MIME type:', error);
            }
          } else {
            try {
              const type = await conn.getFile(buffer);
              if (/^image\//i.test(type.mime)) {
                img = await prepareWAMessageMedia(
                  { image: type.data },
                  { upload: conn.waUploadToServer, ...options },
                );
              } else if (/^video\//i.test(type.mime)) {
                video = await prepareWAMessageMedia(
                  { video: type.data },
                  { upload: conn.waUploadToServer, ...options },
                );
              }
            } catch (error) {
              console.error('Failed to get file type:', error);
            }
          }
        }

        const dynamicButtons = buttons.map((btn) => ({
          name: 'quick_reply',
          buttonParamsJson: JSON.stringify({ display_text: btn[0], id: btn[1] }),
        }));

        if (copy && (typeof copy === 'string' || typeof copy === 'number')) {
          dynamicButtons.push({
            name: 'cta_copy',
            buttonParamsJson: JSON.stringify({ display_text: 'Copy', copy_code: copy }),
          });
        }

        urls?.forEach((url) => {
          dynamicButtons.push({
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({
              display_text: url[0],
              url: url[1],
              merchant_url: url[1],
            }),
          });
        });

        list?.forEach((lister) => {
          dynamicButtons.push({
            name: 'single_select',
            buttonParamsJson: JSON.stringify({ title: lister[0], sections: lister[1] }),
          });
        });

        const interactiveMessage = {
          body: { text: text || '' },
          footer: { text: footer || global.wm || '' },
          header: {
            hasMediaAttachment: !!(img?.imageMessage || video?.videoMessage),
            imageMessage: img?.imageMessage || null,
            videoMessage: video?.videoMessage || null,
          },
          nativeFlowMessage: {
            buttons: dynamicButtons.filter(Boolean),
            messageParamsJson: '',
          },
          mentions: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
          contextInfo: {
            mentionedJid: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
            ...(options.contextInfo || {}),
            ...(conn.temareply?.contextInfo || {}),
            externalAdReply: {
              ...(options.contextInfo?.externalAdReply || {}),
              ...(conn.temareply?.contextInfo?.externalAdReply || {}),
            },
          },
          ...options,
        };

        const messageContent = proto.Message.fromObject({
          viewOnceMessage: {
            message: {
              messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
              interactiveMessage,
            },
          },
        });

        const msgs = await generateWAMessageFromContent(jid, messageContent, {
          userJid: conn.user.jid,
          quoted,
          upload: conn.waUploadToServer,
          ephemeralExpiration: WA_DEFAULT_EPHEMERAL,
        });

        return conn.relayMessage(jid, msgs.message, { messageId: msgs.key.id });
      },
    },
    sendCarousel: {
      async value(jid, text = '', footer = '', text2 = '', messages = [], quoted, options = {}) {
        if (messages.length <= 1) {
          return conn.sendNCarousel(jid, ...(messages[0] || []), quoted, options);
        }

        const cards = await Promise.all(
          messages.map(async ([cardText = '', cardFooter = '', buffer, buttons = [], copy, urls, list]) => {
            let img;
            let video;

            if (buffer) {
              if (/^https?:\/\//i.test(buffer)) {
                try {
                  const response = await fetch(buffer);
                  const contentType = response.headers.get('content-type');
                  if (/^image\//i.test(contentType)) {
                    img = await prepareWAMessageMedia(
                      { image: { url: buffer } },
                      { upload: conn.waUploadToServer, ...options },
                    );
                  } else if (/^video\//i.test(contentType)) {
                    video = await prepareWAMessageMedia(
                      { video: { url: buffer } },
                      { upload: conn.waUploadToServer, ...options },
                    );
                  }
                } catch (error) {
                  console.error('Failed to get MIME type:', error);
                }
              } else {
                try {
                  const type = await conn.getFile(buffer);
                  if (/^image\//i.test(type.mime)) {
                    img = await prepareWAMessageMedia(
                      { image: type.data },
                      { upload: conn.waUploadToServer, ...options },
                    );
                  } else if (/^video\//i.test(type.mime)) {
                    video = await prepareWAMessageMedia(
                      { video: type.data },
                      { upload: conn.waUploadToServer, ...options },
                    );
                  }
                } catch (error) {
                  console.error('Failed to get file type:', error);
                }
              }
            }

            const dynamicButtons = buttons.map((btn) => ({
              name: 'quick_reply',
              buttonParamsJson: JSON.stringify({ display_text: btn[0], id: btn[1] }),
            }));

            const copies = Array.isArray(copy) ? copy : copy ? [copy] : [];
            for (const c of copies) {
              dynamicButtons.push({
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                  display_text: 'Copy',
                  copy_code: Array.isArray(c) ? c[0] : c,
                }),
              });
            }

            urls?.forEach((url) => {
              dynamicButtons.push({
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                  display_text: url[0],
                  url: url[1],
                  merchant_url: url[1],
                }),
              });
            });

            list?.forEach((lister) => {
              dynamicButtons.push({
                name: 'single_select',
                buttonParamsJson: JSON.stringify({ title: lister[0], sections: lister[1] }),
              });
            });

            return {
              body: proto.Message.InteractiveMessage.Body.fromObject({ text: cardText || '' }),
              footer: proto.Message.InteractiveMessage.Footer.fromObject({
                text: cardFooter || global.wm || '',
              }),
              header: proto.Message.InteractiveMessage.Header.fromObject({
                title: text2,
                subtitle: cardText || '',
                hasMediaAttachment: !!(img?.imageMessage || video?.videoMessage),
                imageMessage: img?.imageMessage || null,
                videoMessage: video?.videoMessage || null,
              }),
              nativeFlowMessage:
                proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
                  buttons: dynamicButtons.filter(Boolean),
                  messageParamsJson: '',
                }),
              mentions: typeof cardText === 'string' ? conn.parseMention(cardText || '@0') : [],
              contextInfo: {
                mentionedJid:
                  typeof cardText === 'string' ? conn.parseMention(cardText || '@0') : [],
                ...(options.contextInfo || {}),
                ...(conn.temareply?.contextInfo || {}),
              },
            };
          }),
        );

        const interactiveMessage = proto.Message.InteractiveMessage.create({
          body: proto.Message.InteractiveMessage.Body.fromObject({ text: text || '' }),
          footer: proto.Message.InteractiveMessage.Footer.fromObject({
            text: footer || global.wm || '',
          }),
          header: proto.Message.InteractiveMessage.Header.fromObject({
            title: text || '',
            subtitle: text || '',
            hasMediaAttachment: false,
          }),
          carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({ cards }),
          mentions: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
          contextInfo: {
            mentionedJid: typeof text === 'string' ? conn.parseMention(text || '@0') : [],
            ...(options.contextInfo || {}),
            ...(conn.temareply?.contextInfo || {}),
          },
        });

        const messageContent = proto.Message.fromObject({
          viewOnceMessage: {
            message: {
              messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
              interactiveMessage,
            },
          },
        });

        const msgs = await generateWAMessageFromContent(jid, messageContent, {
          userJid: conn.user.jid,
          quoted,
          upload: conn.waUploadToServer,
          ephemeralExpiration: WA_DEFAULT_EPHEMERAL,
        });

        return conn.relayMessage(jid, msgs.message, { messageId: msgs.key.id });
      },
    },
    sendButton: {
      async value(jid, text = '', footer = '', buffer, buttons = [], copy, urls, quoted, options = {}) {
        let img;
        let video;

        if (buffer) {
          if (/^https?:\/\//i.test(buffer)) {
            try {
              const response = await fetch(buffer);
              const contentType = response.headers.get('content-type');
              if (/^image\//i.test(contentType)) {
                img = await prepareWAMessageMedia(
                  { image: { url: buffer } },
                  { upload: conn.waUploadToServer },
                );
              } else if (/^video\//i.test(contentType)) {
                video = await prepareWAMessageMedia(
                  { video: { url: buffer } },
                  { upload: conn.waUploadToServer },
                );
              }
            } catch (error) {
              console.error('Failed to get MIME type:', error);
            }
          } else {
            try {
              const type = await conn.getFile(buffer);
              if (/^image\//i.test(type.mime)) {
                img = await prepareWAMessageMedia(
                  { image: type.data },
                  { upload: conn.waUploadToServer },
                );
              } else if (/^video\//i.test(type.mime)) {
                video = await prepareWAMessageMedia(
                  { video: type.data },
                  { upload: conn.waUploadToServer },
                );
              }
            } catch (error) {
              console.error('Failed to get file type:', error);
            }
          }
        }

        const dynamicButtons = buttons.map((btn) => ({
          name: 'quick_reply',
          buttonParamsJson: JSON.stringify({ display_text: btn[0], id: btn[1] }),
        }));

        if (copy && (typeof copy === 'string' || typeof copy === 'number')) {
          dynamicButtons.push({
            name: 'cta_copy',
            buttonParamsJson: JSON.stringify({ display_text: 'Copy', copy_code: copy }),
          });
        }

        urls?.forEach((url) => {
          dynamicButtons.push({
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({
              display_text: url[0],
              url: url[1],
              merchant_url: url[1],
            }),
          });
        });

        const interactiveMessage = {
          body: { text },
          footer: { text: footer },
          header: {
            hasMediaAttachment: false,
            imageMessage: img ? img.imageMessage : null,
            videoMessage: video ? video.videoMessage : null,
          },
          nativeFlowMessage: { buttons: dynamicButtons, messageParamsJson: '' },
        };

        const msg = generateWAMessageFromContent(
          jid,
          { viewOnceMessage: { message: { interactiveMessage } } },
          { userJid: conn.user.jid, quoted },
        );

        return conn.relayMessage(jid, msg.message, { messageId: msg.key.id, ...options });
      },
    },
    sendList: {
      async value(jid, title, text, buttonText, listSections, quoted, options = {}) {
        const sections = [...listSections];
        const message = {
          interactiveMessage: {
            header: { title },
            body: { text },
            nativeFlowMessage: {
              buttons: [
                {
                  name: 'single_select',
                  buttonParamsJson: JSON.stringify({ title: buttonText, sections }),
                },
              ],
              messageParamsJson: '',
            },
          },
        };
        return conn.relayMessage(jid, { viewOnceMessage: { message } }, {});
      },
    },
    sendEvent: {
      async value(jid, text, description, location, link) {
        const msg = generateWAMessageFromContent(
          jid,
          {
            messageContextInfo: { messageSecret: randomBytes(32) },
            eventMessage: {
              isCanceled: false,
              name: text,
              description,
              location: {
                degreesLatitude: 0,
                degreesLongitude: 0,
                name: location,
              },
              joinLink: link,
              startTime: Date.now(),
            },
          },
          {},
        );

        return conn.relayMessage(jid, msg.message, { messageId: msg.key.id });
      },
      enumerable: true,
    },
    sendPoll: {
      async value(jid, name = '', optiPoll, options = {}) {
        if (!Array.isArray(optiPoll[0]) && typeof optiPoll[0] === 'string') optiPoll = [optiPoll];
        const pollMessage = {
          name,
          options: optiPoll.map((btn) => ({
            optionName: (!nullish(btn[0]) && btn[0]) || '',
          })),
          selectableOptionsCount: 1,
        };
        return conn.relayMessage(jid, { pollCreationMessage: pollMessage }, { ...options });
      },
    },
    sendHydrated: {
      async value(
        jid,
        text = '',
        footer = '',
        buffer,
        url,
        urlText,
        call,
        callText,
        buttons = [],
        quoted,
        options = {},
      ) {
        let type;
        if (buffer) {
          try {
            type = await conn.getFile(buffer);
            buffer = type.data;
          } catch {}
        }

        const templateButtons = [];

        if (url || urlText) {
          if (!Array.isArray(url)) url = [url];
          if (!Array.isArray(urlText)) urlText = [urlText];
          url.forEach((value, i) => {
            templateButtons.push({
              index: templateButtons.length + i + 1,
              urlButton: {
                displayText: urlText[i] || value || '',
                url: value || urlText[i] || '',
              },
            });
          });
        }

        if (call || callText) {
          if (!Array.isArray(call)) call = [call];
          if (!Array.isArray(callText)) callText = [callText];
          call.forEach((value, i) => {
            templateButtons.push({
              index: templateButtons.length + i + 1,
              callButton: {
                displayText: callText[i] || value || '',
                phoneNumber: value || callText[i] || '',
              },
            });
          });
        }

        if (buttons.length) {
          if (!Array.isArray(buttons[0])) buttons = [buttons];
          buttons.forEach(([buttonText, id], index) => {
            templateButtons.push({
              index: templateButtons.length + index + 1,
              quickReplyButton: {
                displayText: buttonText || id || '',
                id: id || buttonText || '',
              },
            });
          });
        }

        const message = {
          ...options,
          [buffer ? 'caption' : 'text']: text || '',
          footer,
          templateButtons,
          ...(buffer
            ? options.asLocation && /image/.test(type.mime)
              ? { location: { ...options, jpegThumbnail: buffer } }
              : {
                  [/video/.test(type.mime)
                    ? 'video'
                    : /image/.test(type.mime)
                      ? 'image'
                      : 'document']: buffer,
                }
            : {}),
        };

        return conn.sendMessage(jid, message, {
          quoted,
          upload: conn.waUploadToServer,
          ...options,
        });
      },
      enumerable: true,
    },
    cMod: {
      value(jid, message, text = '', sender = conn.user.jid, options = {}) {
        if (options.mentions && !Array.isArray(options.mentions)) {
          options.mentions = [options.mentions];
        }
        const copy = message.toJSON();
        delete copy.message.messageContextInfo;
        delete copy.message.senderKeyDistributionMessage;
        const mtype = Object.keys(copy.message)[0];
        const msg = copy.message;
        const content = msg[mtype];

        if (typeof content === 'string') msg[mtype] = text || content;
        else if (content.caption) content.caption = text || content.caption;
        else if (content.text) content.text = text || content.text;

        if (typeof content !== 'string') {
          msg[mtype] = { ...content, ...options };
          msg[mtype].contextInfo = {
            ...(content.contextInfo || {}),
            mentionedJid: options.mentions || content.contextInfo?.mentionedJid || [],
          };
        }

        if (copy.participant) sender = copy.participant = sender || copy.participant;
        else if (copy.key.participant) sender = copy.key.participant = sender || copy.key.participant;

        if (copy.key.remoteJid.includes('@s.whatsapp.net')) sender = sender || copy.key.remoteJid;
        else if (copy.key.remoteJid.includes('@broadcast')) sender = sender || copy.key.remoteJid;

        copy.key.remoteJid = jid;
        copy.key.fromMe = areJidsSameUser(sender, conn.user.id) || false;
        return proto.WebMessageInfo.fromObject(copy);
      },
      enumerable: true,
    },
    copyNForward: {
      async value(jid, message, forwardingScore = true, options = {}) {
        let vtype;
        if (options.readViewOnce && message.message.viewOnceMessage?.message) {
          vtype = Object.keys(message.message.viewOnceMessage.message)[0];
          delete message.message.viewOnceMessage.message[vtype].viewOnce;
          message.message = proto.Message.fromObject(
            JSON.parse(JSON.stringify(message.message.viewOnceMessage.message)),
          );
          message.message[vtype].contextInfo = message.message.viewOnceMessage.contextInfo;
        }

        const mtype = Object.keys(message.message)[0];
        let m = generateForwardMessageContent(message, !!forwardingScore);
        const ctype = Object.keys(m)[0];

        if (forwardingScore && typeof forwardingScore === 'number' && forwardingScore > 1) {
          m[ctype].contextInfo.forwardingScore += forwardingScore;
        }

        m[ctype].contextInfo = {
          ...(message.message[mtype].contextInfo || {}),
          ...(m[ctype].contextInfo || {}),
        };

        m = generateWAMessageFromContent(jid, m, { ...options, userJid: conn.user.jid });

        await conn.relayMessage(jid, m.message, {
          messageId: m.key.id,
          additionalAttributes: { ...options },
        });
        return m;
      },
      enumerable: true,
    },
    fakeReply: {
      value(jid, text = '', fakeJid = conn.user.jid, fakeText = '', fakeGroupJid, options) {
        return conn.reply(
          jid,
          text,
          createFakeQuoted(fakeText, {
            participant: fakeJid,
            remoteJid: fakeGroupJid || jid,
            fromMe: areJidsSameUser(fakeJid, conn.user.id),
          }),
          options,
        );
      },
    },
    downloadM: {
      async value(m, type, saveToFile) {
        let filename;
        if (!m || !(m.url || m.directPath)) return Buffer.alloc(0);

        const stream = await downloadContentFromMessage(m, type);
        let buffer = Buffer.from([]);
        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

        if (saveToFile) ({ filename } = await conn.getFile(buffer, true));
        return saveToFile && fs.existsSync(filename) ? filename : buffer;
      },
      enumerable: true,
    },
    parseMention: {
      value(text = '') {
        try {
          const isCountryCode = (number) => {
            const len = number.length;
            if (len < 8 || len > 13) return false;
            if (len > 10 && number.startsWith('9')) return false;
            return [...Object.keys(countryCodes)].some((code) => number.startsWith(code));
          };
          return (text.match(/@(\d{5,20})/g) || [])
            .map((m) => m.substring(1))
            .map((number) => (isCountryCode(number) ? `${number}@s.whatsapp.net` : `${number}@lid`));
        } catch {
          return [];
        }
      },
      enumerable: true,
    },
    getName: {
      value(jid = '', withoutContact = false) {
        try {
          if (!jid || typeof jid !== 'string' || jid.includes('No SenderKeyRecord')) return '';
          jid = conn.decodeJid(jid);
          withoutContact = conn.withoutContact || withoutContact;

          if (jid.endsWith('@g.us')) {
            return new Promise(async (resolve) => {
              try {
                let v = conn.chats[jid] || {};
                if (!(v.name || v.subject)) v = await conn.groupMetadata(jid).catch(() => ({}));
                resolve(
                  v.name ||
                    v.subject ||
                    PhoneNumber('+' + jid.replace('@s.whatsapp.net', '')).getNumber(
                      'international',
                    ),
                );
              } catch {
                resolve('');
              }
            });
          }

          const v =
            jid === '0@s.whatsapp.net'
              ? { jid, vname: 'WhatsApp' }
              : areJidsSameUser(jid, conn.user.id)
                ? conn.user
                : conn.chats[jid] || {};

          return (
            (withoutContact ? '' : v.name) ||
            v.subject ||
            v.vname ||
            v.notify ||
            v.verifiedName ||
            PhoneNumber('+' + jid.replace('@s.whatsapp.net', '')).getNumber('international')
          );
        } catch {
          return '';
        }
      },
    },
    loadMessage: {
      value(messageID) {
        return Object.entries(conn.chats)
          .filter(([, { messages }]) => typeof messages === 'object')
          .find(([, { messages }]) =>
            Object.entries(messages).find(([k, v]) => k === messageID || v.key?.id === messageID),
          )?.[1].messages?.[messageID];
      },
      enumerable: true,
    },
    sendGroupV4Invite: {
      async value(
        jid,
        participant,
        inviteCode,
        inviteExpiration,
        groupName = 'unknown subject',
        caption = 'Invitation to join my WhatsApp group',
        jpegThumbnail,
        options = {},
      ) {
        const msg = proto.Message.fromObject({
          groupInviteMessage: proto.GroupInviteMessage.fromObject({
            inviteCode,
            inviteExpiration: parseInt(inviteExpiration) || +new Date(new Date() + 3 * 86400000),
            groupJid: jid,
            groupName: (groupName ? groupName : await conn.getName(jid)) || null,
            jpegThumbnail: Buffer.isBuffer(jpegThumbnail) ? jpegThumbnail : null,
            caption,
          }),
        });
        const message = generateWAMessageFromContent(participant, msg, options);
        await conn.relayMessage(participant, message.message, {
          messageId: message.key.id,
          additionalAttributes: { ...options },
        });
        return message;
      },
      enumerable: true,
    },
    processMessageStubType: {
      async value(m) {
        if (!m.messageStubType) return;
        const chat = conn.decodeJid(
          m.key.remoteJid || m.message?.senderKeyDistributionMessage?.groupId || '',
        );
        if (!chat || chat === 'status@broadcast') return;

        const emitGroupUpdate = (update) => conn.ev.emit('groups.update', [{ id: chat, ...update }]);

        switch (m.messageStubType) {
          case WAMessageStubType.REVOKE:
          case WAMessageStubType.GROUP_CHANGE_INVITE_LINK:
            emitGroupUpdate({ revoke: m.messageStubParameters[0] });
            break;
          case WAMessageStubType.GROUP_CHANGE_ICON:
            emitGroupUpdate({ icon: m.messageStubParameters[0] });
            break;
          default:
            break;
        }

        if (!chat.endsWith('@g.us')) return;
        let chats = conn.chats[chat];
        if (!chats) chats = conn.chats[chat] = { id: chat };
        chats.isChats = true;
        const metadata = await conn.groupMetadata(chat).catch(() => null);
        if (!metadata) return;
        chats.subject = metadata.subject;
        chats.metadata = metadata;
      },
    },
    insertAllGroup: {
      async value() {
        const groups = (await conn.groupFetchAllParticipating().catch(() => null)) || {};
        for (const group in groups) {
          conn.chats[group] = {
            ...(conn.chats[group] || {}),
            id: group,
            subject: groups[group].subject,
            isChats: true,
            metadata: groups[group],
          };
        }
        return conn.chats;
      },
    },
    pushMessage: {
      async value(m) {
        if (!m) return;
        if (!Array.isArray(m)) m = [m];

        for (const message of m) {
          try {
            if (!message) continue;

            if (message.messageStubType && message.messageStubType != WAMessageStubType.CIPHERTEXT) {
              conn.processMessageStubType(message).catch(console.error);
            }

            const _mtype = Object.keys(message.message || {});
            const mtype =
              (!['senderKeyDistributionMessage', 'messageContextInfo'].includes(_mtype[0]) &&
                _mtype[0]) ||
              (_mtype.length >= 3 && _mtype[1] !== 'messageContextInfo' && _mtype[1]) ||
              _mtype[_mtype.length - 1];

            const chat = conn.decodeJid(
              message.key.remoteJid || message.message?.senderKeyDistributionMessage?.groupId || '',
            );

            if (message.message?.[mtype]?.contextInfo?.quotedMessage) {
              const context = message.message[mtype].contextInfo;
              let participant = conn.decodeJid(context.participant);
              const remoteJid = conn.decodeJid(context.remoteJid || participant);
              const quoted = message.message[mtype].contextInfo.quotedMessage;

              if (remoteJid && remoteJid !== 'status@broadcast' && quoted) {
                let qMtype = Object.keys(quoted)[0];
                if (qMtype == 'conversation') {
                  quoted.extendedTextMessage = { text: quoted[qMtype] };
                  delete quoted.conversation;
                  qMtype = 'extendedTextMessage';
                }
                if (!quoted[qMtype].contextInfo) quoted[qMtype].contextInfo = {};
                quoted[qMtype].contextInfo.mentionedJid =
                  context.mentionedJid || quoted[qMtype].contextInfo.mentionedJid || [];

                const isGroup = remoteJid.endsWith('g.us');
                if (isGroup && !participant) participant = remoteJid;

                const qM = {
                  key: {
                    remoteJid,
                    fromMe: areJidsSameUser(conn.user.jid, remoteJid),
                    id: context.stanzaId,
                    participant,
                  },
                  message: JSON.parse(JSON.stringify(quoted)),
                  ...(isGroup ? { participant } : {}),
                };

                let qChats = conn.chats[participant];
                if (!qChats) qChats = conn.chats[participant] = { id: participant, isChats: !isGroup };
                if (!qChats.messages) qChats.messages = {};
                if (!qChats.messages[context.stanzaId] && !qM.key.fromMe) {
                  qChats.messages[context.stanzaId] = qM;
                }

                const qChatsMessages = Object.entries(qChats.messages);
                if (qChatsMessages.length > 40) {
                  qChats.messages = Object.fromEntries(
                    qChatsMessages.slice(30, qChatsMessages.length),
                  );
                }
              }
            }

            if (!chat || chat === 'status@broadcast') continue;

            const isGroup = chat.endsWith('@g.us');
            let chats = conn.chats[chat];
            if (!chats) {
              if (isGroup) await conn.insertAllGroup().catch(console.error);
              chats = conn.chats[chat] = { id: chat, isChats: true, ...(conn.chats[chat] || {}) };
            }

            let metadata;
            let sender;
            if (isGroup) {
              if (!chats.subject || !chats.metadata) {
                metadata = (await conn.groupMetadata(chat).catch(() => ({}))) || {};
                if (!chats.subject) chats.subject = metadata.subject || '';
                if (!chats.metadata) chats.metadata = metadata;
              }
              sender = conn.decodeJid(
                (message.key?.fromMe && conn.user.id) ||
                  message.participant ||
                  message.key?.participant ||
                  chat ||
                  '',
              );
              if (sender !== chat) {
                let senderChat = conn.chats[sender];
                if (!senderChat) senderChat = conn.chats[sender] = { id: sender };
                if (!senderChat.name) senderChat.name = message.pushName || senderChat.name || '';
              }
            } else if (!chats.name) {
              chats.name = message.pushName || chats.name || '';
            }

            if (['senderKeyDistributionMessage', 'messageContextInfo'].includes(mtype)) continue;

            chats.isChats = true;
            if (!chats.messages) chats.messages = {};

            const fromMe = message.key.fromMe || areJidsSameUser(sender || chat, conn.user.id);

            if (
              !['protocolMessage'].includes(mtype) &&
              !fromMe &&
              message.messageStubType != WAMessageStubType.CIPHERTEXT &&
              message.message
            ) {
              delete message.message.messageContextInfo;
              delete message.message.senderKeyDistributionMessage;
              chats.messages[message.key.id] = JSON.parse(JSON.stringify(message, null, 2));

              const chatsMessages = Object.entries(chats.messages);
              if (chatsMessages.length > 40) {
                chats.messages = Object.fromEntries(
                  chatsMessages.slice(30, chatsMessages.length),
                );
              }
            }
          } catch (error) {
            console.error(error);
          }
        }
      },
    },
    serializeM: {
      value(m) {
        return smsg(conn, m);
      },
    },
    ...(typeof conn.chatRead !== 'function'
      ? {
          chatRead: {
            value(jid, participant = conn.user.jid, messageID) {
              return conn.sendReadReceipt(jid, participant, [messageID]);
            },
            enumerable: true,
          },
        }
      : {}),
    ...(typeof conn.setStatus !== 'function'
      ? {
          setStatus: {
            value(status) {
              return conn.query({
                tag: 'iq',
                attrs: { to: 's.whatsapp.net', type: 'set', xmlns: 'status' },
                content: [
                  { tag: 'status', attrs: {}, content: Buffer.from(status, 'utf-8') },
                ],
              });
            },
            enumerable: true,
          },
        }
      : {}),
  });

  if (sock.user?.id) sock.user.jid = sock.decodeJid(sock.user.id);
  store.bind(sock);
  return sock;
}

// Country codes for mention parsing.
const countryCodes = Object.fromEntries(
  [
    '1', '7', '20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45',
    '46', '47', '48', '49', '51', '52', '53', '54', '55', '56', '57', '58', '60', '61', '62', '63',
    '64', '65', '66', '81', '82', '84', '86', '90', '91', '92', '93', '94', '95', '98', '211', '212',
    '213', '216', '218', '220', '221', '222', '223', '224', '225', '226', '227', '228', '229', '230',
    '231', '232', '233', '234', '235', '236', '237', '238', '239', '240', '241', '242', '243', '244',
    '245', '246', '248', '249', '250', '251', '252', '253', '254', '255', '256', '257', '258', '260',
    '261', '262', '263', '264', '265', '266', '267', '268', '269', '290', '291', '297', '298', '299',
    '350', '351', '352', '353', '354', '355', '356', '357', '358', '359', '370', '371', '372', '373',
    '374', '375', '376', '377', '378', '379', '380', '381', '382', '383', '385', '386', '387', '389',
    '420', '421', '423', '500', '501', '502', '503', '504', '505', '506', '507', '508', '509', '590',
    '591', '592', '593', '594', '595', '596', '597', '598', '599', '670', '672', '673', '674', '675',
    '676', '677', '678', '679', '680', '681', '682', '683', '685', '686', '687', '688', '689', '690',
    '691', '692', '850', '852', '853', '855', '856', '880', '886', '960', '961', '962', '963', '964',
    '965', '966', '967', '968', '970', '971', '972', '973', '974', '975', '976', '977', '978', '979',
    '992', '993', '994', '995', '996', '998',
  ].map((code) => [code, true]),
);

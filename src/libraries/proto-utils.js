// Prototype extensions used across Fang (adapted from TheMystic-Bot-MD).
// Includes the LID -> real JID resolver ("Fu*k You Meta" fix).
import { fileTypeFromBuffer } from 'file-type';
import { isDeepStrictEqual } from 'util';
import * as baileys from 'baileys';

const { jidDecode } = baileys;

export function protoType() {
  Buffer.prototype.toArrayBuffer = function toArrayBufferV2() {
    const ab = new ArrayBuffer(this.length);
    const view = new Uint8Array(ab);
    for (let i = 0; i < this.length; ++i) view[i] = this[i];
    return ab;
  };

  Buffer.prototype.toArrayBufferV2 = function toArrayBuffer() {
    return this.buffer.slice(this.byteOffset, this.byteOffset + this.byteLength);
  };

  ArrayBuffer.prototype.toBuffer = function toBuffer() {
    return Buffer.from(new Uint8Array(this));
  };

  Uint8Array.prototype.getFileType =
    ArrayBuffer.prototype.getFileType =
    Buffer.prototype.getFileType =
      async function getFileType() {
        return await fileTypeFromBuffer(this);
      };

  String.prototype.isNumber = Number.prototype.isNumber = isNumber;

  String.prototype.capitalize = function capitalize() {
    return this.charAt(0).toUpperCase() + this.slice(1, this.length);
  };

  String.prototype.capitalizeV2 = function capitalizeV2() {
    return this.split(' ').map((v) => v.capitalize()).join(' ');
  };

  // Resolves a @lid JID to the real phone-number JID using group metadata.
  String.prototype.resolveLidToRealJid = (function () {
    const lidCache = new Map();

    return async function (groupChatId, conn, maxRetries = 3, retryDelay = 2000) {
      const inputJid = this.toString();
      if (!inputJid.endsWith('@lid') || !groupChatId?.endsWith('@g.us')) {
        return inputJid.includes('@') ? inputJid : `${inputJid}@s.whatsapp.net`;
      }
      if (lidCache.has(inputJid)) return lidCache.get(inputJid);

      const lidToFind = inputJid.split('@')[0];
      let attempts = 0;

      while (attempts < maxRetries) {
        try {
          const metadata = await conn?.groupMetadata(groupChatId);
          if (!metadata?.participants) throw new Error('No participants returned');

          for (const participant of metadata.participants) {
            try {
              // Baileys 7 participants: { id, phoneNumber, lid, admin }; there is no `.jid`.
              const participantJid =
                participant?.phoneNumber ||
                (participant?.id?.endsWith('@s.whatsapp.net') ? participant.id : null);
              const participantLid = (participant?.lid || participant?.id || '').split('@')[0];

              if (participantLid === lidToFind && participantJid) {
                lidCache.set(inputJid, participantJid);
                return participantJid;
              }
              if (!participantJid) continue;

              const contactDetails = await conn?.onWhatsApp(participantJid);
              if (!contactDetails?.[0]?.lid) continue;
              const possibleLid = contactDetails[0].lid.split('@')[0];
              if (possibleLid === lidToFind) {
                lidCache.set(inputJid, participantJid);
                return participantJid;
              }
            } catch {
              continue;
            }
          }

          lidCache.set(inputJid, inputJid);
          return inputJid;
        } catch {
          if (++attempts >= maxRetries) {
            lidCache.set(inputJid, inputJid);
            return inputJid;
          }
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
        }
      }
      return inputJid;
    };
  })();

  String.prototype.decodeJid = function decodeJid() {
    if (/:\d+@/gi.test(this)) {
      const decode = jidDecode(this) || {};
      return ((decode.user && decode.server && decode.user + '@' + decode.server) || this).trim();
    }
    return this.trim();
  };

  Number.prototype.toTimeString = function toTimeString() {
    const seconds = Math.floor((this / 1000) % 60);
    const minutes = Math.floor((this / (60 * 1000)) % 60);
    const hours = Math.floor((this / (60 * 60 * 1000)) % 24);
    const days = Math.floor(this / (24 * 60 * 60 * 1000));
    return (
      (days ? `${days} day(s) ` : '') +
      (hours ? `${hours} hour(s) ` : '') +
      (minutes ? `${minutes} minute(s) ` : '') +
      (seconds ? `${seconds} second(s)` : '')
    ).trim();
  };

  Number.prototype.getRandom = String.prototype.getRandom = Array.prototype.getRandom = getRandom;
}

export function logic(check, inp, out) {
  if (inp.length !== out.length) throw new Error('Input and Output must have same length');
  for (const i in inp) if (isDeepStrictEqual(check, inp[i])) return out[i];
  return null;
}

function isNumber() {
  const int = parseInt(this);
  return typeof int === 'number' && !isNaN(int);
}

function getRandom() {
  if (Array.isArray(this) || typeof this === 'string') {
    return this[Math.floor(Math.random() * this.length)];
  }
  return Math.floor(Math.random() * this);
}

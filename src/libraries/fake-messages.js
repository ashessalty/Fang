// Builds a fake quoted message (used by fakeReply).
import * as baileys from 'baileys';

const proto = baileys.proto ?? baileys.default?.proto;
let counter = 0;

export function createFakeQuoted(text = '', { participant, remoteJid, fromMe = false } = {}) {
  counter += 1;
  return proto.WebMessageInfo.fromObject({
    key: {
      fromMe,
      id: `FAKE_${Date.now()}_${counter}`,
      remoteJid,
      participant,
    },
    message: { conversation: String(text) },
  });
}

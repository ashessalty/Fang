// Fetches the current WhatsApp Web version used by the socket.
// Connecting with an outdated version causes 405 / loggedOut errors.
import * as baileys from 'baileys';

export async function fetchLatestWaVersion() {
  try {
    if (typeof baileys.fetchLatestWaWebVersion === 'function') {
      const { version } = await baileys.fetchLatestWaWebVersion();
      return version;
    }
    if (typeof baileys.fetchLatestBaileysVersion === 'function') {
      const { version } = await baileys.fetchLatestBaileysVersion();
      return version;
    }
  } catch (error) {
    console.warn(
      '[ WARN ] Could not fetch the latest WhatsApp Web version:',
      error?.message || error,
    );
  }
  return null;
}

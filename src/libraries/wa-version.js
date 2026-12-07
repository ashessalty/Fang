// src/libraries/wa-version.js
// Current WhatsApp Web version - shared by the main bot (main.js) and the
// sub-bots (subbot.js).
//
// Baileys 7: without the CURRENT WhatsApp Web version the connection is not
// reliable; connecting with an old version causes 405/loggedOut.
// NOTE: fetchLatest* NEVER throw: if the fetch fails they return the old
// version bundled with the package with isLatest:false. An old try/catch
// never fired and the bot connected with that old version silently. That is
// why isLatest is checked and the DIRECT web.whatsapp.com version
// (fetchLatestWaWebVersion, the most current) is tried FIRST, then the
// Baileys repo one (fetchLatestBaileysVersion, which lags behind the live
// one).
// It is a reusable function: called at startup AND on reconnect. If WhatsApp
// updates its web version the bot disconnects (405 or restartRequired) and on
// reconnect the new version must be used, not the one fetched at startup.
// Returns the version array ([2, 3000, xxxxx]) or null if it could not be
// obtained (without throwing).

import { fetchLatestBaileysVersion, fetchLatestWaWebVersion } from 'baileys';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchLatestWaVersion() {
  for (let attempt = 1; attempt <= 3; attempt++) {
    for (const fetchIt of [fetchLatestWaWebVersion, fetchLatestBaileysVersion]) {
      try {
        const r = await fetchIt();
        if (r?.isLatest && Array.isArray(r.version)) return r.version;
      } catch (e) {
        // fetchIt should not throw, but just in case the other one is tried.
      }
    }
    if (attempt < 3) await sleep(2000 * attempt);
  }
  return null;
}

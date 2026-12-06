// Fang: automatically view WhatsApp status updates.
// Enabled by default. Disable with FANG_AUTO_VIEW_STATUS=false or with the
// per-bot `autoViewStatus` setting in the database.
export async function all(m) {
  if (!m?.key || m.chat !== 'status@broadcast') return;

  const conn = this;
  const enabled =
    global.db?.data?.settings?.[conn.user?.id]?.autoViewStatus ??
    global.autoViewStatus ??
    true;

  if (!enabled) return;

  try {
    await conn.readMessages([m.key]);
  } catch (error) {
    console.error('[ WARN ] Could not view status:', error?.message || error);
  }
}

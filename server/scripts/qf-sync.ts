/* eslint-disable no-console -- a command-line script reports on the terminal */
// Syncs the server's copy of the Quran text now. The server does this by itself twice a day.
// Usage: QF_SYNC_ENABLED=true npm run qf:sync
import { loadConfig } from '../src/config.js';
import { createContentCopy } from '../src/content/index.js';
import { Db } from '../src/db/db.js';

const config = loadConfig();
if (!config.DATABASE_URL) throw new Error('DATABASE_URL is not set');
const db = Db.fromUrl(config.DATABASE_URL);
try {
  const copy = createContentCopy(config, db);
  if (!copy) throw new Error('QF_SYNC_ENABLED and the QF credentials must be set');
  const started = Date.now();
  const result = await copy.refresh(0);
  const peak = Math.round(process.resourceUsage().maxRSS / 1024);
  console.log(
    `${result?.status}: copy is ${copy.status()}, synced ${copy.syncedAt?.toISOString() ?? 'never'}`,
  );
  console.log(`${Math.round((Date.now() - started) / 1000)} s, at most ${peak} MB of memory`);
  if (result?.status === 'done') console.log(`changed: ${result.changed.join(', ') || 'nothing'}`);
  if (result?.status === 'failed') {
    console.error(result.error);
    process.exitCode = 1;
  }
} finally {
  await db.close();
}

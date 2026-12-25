import type { Config } from '../config.js';
import { ContentCache } from '../cache/contentCache.js';
import { QfContentClient } from '../qf/contentClient.js';
import { scopeFor } from '../qf/scopes.js';
import { QfTokenProvider } from '../qf/tokenProvider.js';
import type { Db } from '../db/db.js';
import { SYNCED } from '../qf/sync/resources.js';
import { PgSyncStore } from '../qf/sync/store.js';
import { QfSyncClient } from '../qf/sync/syncClient.js';
import { ContentCopy } from './local/contentCopy.js';
import type { ContentRouteDeps } from './routes.js';

/** Wires the Quran Foundation client from config. Returns null when credentials are missing. */
export function createContentDeps(
  config: Config,
  fetchFn: typeof fetch = fetch,
): ContentRouteDeps | null {
  if (!config.QF_CLIENT_ID || !config.QF_CLIENT_SECRET) return null;
  const tokens = new QfTokenProvider({
    clientId: config.QF_CLIENT_ID,
    clientSecret: config.QF_CLIENT_SECRET,
    oauthBaseUrl: config.QF_OAUTH_BASE_URL,
    scope: scopeFor(config.QF_SCOPE_MODE),
    fetch: fetchFn,
  });
  return {
    client: new QfContentClient({ baseUrl: config.QF_CONTENT_BASE_URL, tokens, fetch: fetchFn }),
    cache: new ContentCache({
      ttlSeconds: config.CONTENT_CACHE_TTL_SECONDS,
      maxEntries: config.CONTENT_CACHE_MAX_ENTRIES,
      maxBytes: config.CONTENT_CACHE_MAX_MB * 1024 * 1024,
    }),
    externalFetch: fetchFn,
  };
}

/** The server's own copy of the Quran text, or null when it is switched off or cannot be kept. */
export function createContentCopy(
  config: Config,
  db: Db | null,
  fetchFn: typeof fetch = fetch,
): ContentCopy | null {
  if (!config.QF_SYNC_ENABLED || !db || !config.QF_CLIENT_ID || !config.QF_CLIENT_SECRET) {
    return null;
  }
  // Its own token: if the sync permission is refused, live reading must go on.
  const tokens = new QfTokenProvider({
    clientId: config.QF_CLIENT_ID,
    clientSecret: config.QF_CLIENT_SECRET,
    oauthBaseUrl: config.QF_OAUTH_BASE_URL,
    scope: 'content.sync.read',
    fetch: fetchFn,
  });
  return new ContentCopy({
    client: new QfSyncClient({ baseUrl: config.QF_CONTENT_BASE_URL, tokens, fetch: fetchFn }),
    store: new PgSyncStore(db),
    resources: SYNCED,
  });
}

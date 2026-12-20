import type { Config } from '../config.js';
import { ContentCache } from '../cache/contentCache.js';
import { QfContentClient } from '../qf/contentClient.js';
import { scopeFor } from '../qf/scopes.js';
import { QfTokenProvider } from '../qf/tokenProvider.js';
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

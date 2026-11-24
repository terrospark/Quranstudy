import { SearchMode } from '@quranjs/api';
import { createServerClient } from '@quranjs/api/server';
import type { Config } from '../config.js';
import { ContentCache } from '../cache/contentCache.js';
import type { SearchRouteDeps } from './routes.js';

/** Wires Quran Foundation exact search. Search credentials and tokens never leave the server. */
export function createSearchDeps(
  config: Config,
  fetchFn: typeof fetch = fetch,
): SearchRouteDeps | null {
  if (!config.QF_CLIENT_ID || !config.QF_CLIENT_SECRET) return null;

  const client = createServerClient({
    clientId: config.QF_CLIENT_ID,
    clientSecret: config.QF_CLIENT_SECRET,
    fetch: fetchFn,
    contentScopeMode: config.QF_SCOPE_MODE,
    services: {
      oauth2BaseUrl: config.QF_OAUTH_BASE_URL,
      searchBaseUrl: config.QF_SEARCH_BASE_URL,
    },
  });

  return {
    search: (query) =>
      client.search.v1.query({
        query: query.q,
        mode: SearchMode.Advanced,
        exactMatchesOnly: '1',
        getText: '1',
        translationIds: [query.translationId],
        filterTranslations: String(query.translationId),
        page: query.page,
        size: 30,
      }),
    cache: new ContentCache({
      ttlSeconds: config.CONTENT_CACHE_TTL_SECONDS,
      maxEntries: config.CONTENT_CACHE_MAX_ENTRIES,
    }),
  };
}

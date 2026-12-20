import { SearchMode } from '@quranjs/api';
import { createServerClient } from '@quranjs/api/server';
import type { Config } from '../config.js';
import { ContentCache } from '../cache/contentCache.js';
import type { SearchRouteDeps } from './routes.js';

const QURAN_COM_SEARCH_URL = 'https://api.quran.com/api/v4/search';
const PAGE_SIZE = 30;

function isMissingSearchScope(err: unknown): boolean {
  return err instanceof Error && /invalid_scope|insufficient_scope/i.test(err.message);
}

async function fallbackPublicSearch(
  fetchFn: typeof fetch,
  query: { q: string; translationId: number; page: number },
): Promise<Awaited<ReturnType<SearchRouteDeps['search']>>> {
  const params = new URLSearchParams({
    q: query.q,
    translations: String(query.translationId),
    page: String(query.page),
    size: String(PAGE_SIZE),
  });
  const res = await fetchFn(`${QURAN_COM_SEARCH_URL}?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Quran.com v4 search returned HTTP ${res.status}`);
  const payload = (await res.json()) as {
    search?: {
      current_page?: unknown;
      total_pages?: unknown;
      total_results?: unknown;
      results?: unknown[];
    };
  };
  const s = payload.search ?? {};
  const currentPage = Number(s.current_page ?? query.page) || query.page;
  const totalPages = Math.max(Number(s.total_pages ?? 0) || 0, 0);
  const rawResults = Array.isArray(s.results) ? s.results : [];
  const verses = rawResults.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return [];
    const row = item as Record<string, unknown>;
    const key = typeof row.verse_key === 'string' ? row.verse_key : '';
    if (!key) return [];
    const arabic = typeof row.text === 'string' ? row.text : undefined;
    const translations = Array.isArray(row.translations) ? row.translations : [];
    const preferred =
      translations.find(
        (t) =>
          typeof t === 'object' &&
          t !== null &&
          Number((t as Record<string, unknown>).resource_id) === query.translationId,
      ) ?? translations[0];
    const snippet =
      typeof preferred === 'object' &&
      preferred !== null &&
      typeof (preferred as Record<string, unknown>).text === 'string'
        ? ((preferred as Record<string, unknown>).text as string)
        : '';
    return [
      {
        resultType: 'ayah',
        key,
        name: snippet || arabic || key,
        ...(arabic ? { arabic } : {}),
      },
    ];
  });
  const totalRecords = Number(s.total_results ?? verses.length) || 0;
  return {
    pagination: {
      currentPage,
      nextPage: currentPage < totalPages ? currentPage + 1 : null,
      perPage: PAGE_SIZE,
      totalPages,
      totalRecords,
    },
    result: {
      navigation: [],
      verses,
    },
  } as unknown as Awaited<ReturnType<SearchRouteDeps['search']>>;
}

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

  let scopeUnavailable = false;

  return {
    search: async (query) => {
      if (scopeUnavailable) {
        return fallbackPublicSearch(fetchFn, query);
      }
      try {
        return await client.search.v1.query({
          query: query.q,
          mode: SearchMode.Advanced,
          exactMatchesOnly: '1',
          getText: '1',
          translationIds: [query.translationId],
          filterTranslations: String(query.translationId),
          page: query.page,
          size: PAGE_SIZE,
        });
      } catch (err) {
        if (isMissingSearchScope(err)) {
          scopeUnavailable = true;
          return fallbackPublicSearch(fetchFn, query);
        }
        throw err;
      }
    },
    cache: new ContentCache({
      ttlSeconds: config.CONTENT_CACHE_TTL_SECONDS,
      maxEntries: config.CONTENT_CACHE_MAX_ENTRIES,
      maxBytes: config.CONTENT_CACHE_MAX_MB * 1024 * 1024,
    }),
  };
}

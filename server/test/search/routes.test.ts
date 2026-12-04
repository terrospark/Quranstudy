import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { ContentCache } from '../../src/cache/contentCache.js';
import { loadConfig } from '../../src/config.js';
import { createSearchDeps } from '../../src/search/index.js';
import type { SearchRouteDeps } from '../../src/search/routes.js';
import { createFakeFetch, json } from '../helpers/fakeFetch.js';

let app: FastifyInstance;

const result = {
  pagination: {
    currentPage: 1,
    nextPage: null,
    perPage: 30,
    totalPages: 1,
    totalRecords: 1,
  },
  result: {
    verses: [
      {
        key: '2:255',
        name: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ',
        arabic: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ',
      },
    ],
  },
};

function deps(search: SearchRouteDeps['search']): SearchRouteDeps {
  return {
    search,
    cache: new ContentCache({ ttlSeconds: 3600, maxEntries: 20 }),
  };
}

afterEach(async () => {
  await app?.close();
  vi.restoreAllMocks();
});

describe('Quran search routes', () => {
  it('validates, normalizes, and caches exact-search requests', async () => {
    const search = vi.fn(async () => result as never);
    app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }), search: deps(search) });

    const first = await app.inject('/v1/search?q=%20mercy%20&translation_id=20');
    const second = await app.inject('/v1/search?q=mercy&translation_id=20&page=1');

    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual(result);
    expect(first.headers['cache-control']).toBe('public, max-age=3600');
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith({ q: 'mercy', translationId: 20, page: 1 });
    expect(second.json()).toEqual(result);
  });

  it('rejects blank, oversized, malformed, or unexpected query parameters', async () => {
    app = await buildApp({
      config: loadConfig({ NODE_ENV: 'test' }),
      search: deps(async () => result as never),
    });

    expect((await app.inject('/v1/search?q=%20&translation_id=20')).statusCode).toBe(400);
    expect((await app.inject(`/v1/search?q=${'x'.repeat(201)}&translation_id=20`)).statusCode).toBe(
      400,
    );
    expect((await app.inject('/v1/search?q=mercy&translation_id=0')).statusCode).toBe(400);
    expect((await app.inject('/v1/search?q=mercy&translation_id=20&other=1')).statusCode).toBe(400);
  });

  it('returns an explicit unavailable response without configured QF credentials', async () => {
    app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }), search: null });

    const response = await app.inject('/v1/search?q=mercy&translation_id=20');
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('search_not_configured');
  });

  it('does not expose upstream error details', async () => {
    app = await buildApp({
      config: loadConfig({ NODE_ENV: 'test' }),
      search: deps(async () => {
        throw new Error('secret upstream details');
      }),
    });

    const response = await app.inject('/v1/search?q=mercy&translation_id=20');
    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({
      error: { code: 'upstream_error', message: 'Quran search is temporarily unavailable' },
    });
    expect(response.body).not.toContain('secret upstream details');
  });

  it('uses the official server SDK with exact-match and selected-translation filters', async () => {
    const fake = createFakeFetch((request) =>
      request.url.endsWith('/oauth2/token')
        ? json({ access_token: 'test-token', expires_in: 3600, token_type: 'Bearer' })
        : json({
            pagination: {
              current_page: 1,
              next_page: null,
              per_page: 30,
              total_pages: 1,
              total_records: 0,
            },
            result: { navigation: [], verses: [] },
          }),
    );
    const config = loadConfig({
      NODE_ENV: 'test',
      QF_CLIENT_ID: 'test-client',
      QF_CLIENT_SECRET: 'test-secret',
      QF_OAUTH_BASE_URL: 'https://oauth.test',
      QF_SEARCH_BASE_URL: 'https://search.test',
    });
    const search = createSearchDeps(config, fake.fetch);
    expect(search).not.toBeNull();
    await search!.search({ q: 'mercy', translationId: 20, page: 2 });

    const request = fake.calls.find((call) => call.url.startsWith('https://search.test/'));
    expect(request).toBeDefined();
    const url = new URL(request!.url);
    expect(url.pathname).toBe('/v1/search');
    expect(url.searchParams.get('query')).toBe('mercy');
    expect(url.searchParams.get('mode')).toBe('advanced');
    expect(url.searchParams.get('exact_matches_only')).toBe('1');
    expect(url.searchParams.get('translation_ids')).toBe('20');
    expect(url.searchParams.get('filter_translations')).toBe('20');
    expect(url.searchParams.get('page')).toBe('2');
    expect(request!.headers['x-auth-token']).toBe('test-token');
    expect(request!.headers['x-client-id']).toBe('test-client');
  });

  it('falls back to Quran.com v4 search when granular credentials lack the search scope', async () => {
    const fake = createFakeFetch((request) => {
      if (request.url.endsWith('/oauth2/token')) {
        return json(
          { error: 'invalid_scope', error_description: 'The requested scope is invalid' },
          400,
        );
      }
      if (request.url.startsWith('https://api.quran.com/api/v4/search')) {
        return json({
          search: {
            query: 'patience',
            current_page: 1,
            total_pages: 2,
            total_results: 35,
            results: [
              {
                verse_key: '70:5',
                text: 'فَٱصْبِرْ صَبْرًا جَمِيلًا',
                translations: [
                  { resource_id: 20, text: 'So be patient with gracious <em>patience</em>.' },
                ],
              },
            ],
          },
        });
      }
      return json({ error: 'unexpected' }, 500);
    });
    const config = loadConfig({
      NODE_ENV: 'test',
      QF_CLIENT_ID: 'granular-client',
      QF_CLIENT_SECRET: 'granular-secret',
      QF_SCOPE_MODE: 'granular',
      QF_OAUTH_BASE_URL: 'https://oauth.test',
      QF_SEARCH_BASE_URL: 'https://search.test',
    });
    const search = createSearchDeps(config, fake.fetch);
    const out = await search!.search({ q: 'patience', translationId: 20, page: 1 });
    expect(out).toEqual({
      pagination: {
        currentPage: 1,
        nextPage: 2,
        perPage: 30,
        totalPages: 2,
        totalRecords: 35,
      },
      result: {
        navigation: [],
        verses: [
          {
            resultType: 'ayah',
            key: '70:5',
            name: 'So be patient with gracious <em>patience</em>.',
            arabic: 'فَٱصْبِرْ صَبْرًا جَمِيلًا',
          },
        ],
      },
    });
  });
});

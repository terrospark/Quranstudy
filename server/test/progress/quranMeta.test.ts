import { describe, expect, it } from 'vitest';
import { ContentCache } from '../../src/cache/contentCache.js';
import type { ContentRouteDeps } from '../../src/content/routes.js';
import { createQuranMeta } from '../../src/progress/quranMeta.js';

function fakeContent() {
  const calls: string[] = [];
  const content = {
    client: {
      buildUrl: (path: string, query: Record<string, string> = {}) =>
        `${path}?${new URLSearchParams(query).toString()}`,
      get: async (path: string, query: Record<string, string> = {}) => {
        calls.push(path);
        if (path === '/chapters') {
          return {
            chapters: Array.from({ length: 114 }, (_, i) => ({ id: i + 1, verses_count: i + 3 })),
          };
        }
        if (path.startsWith('/verses/by_page/')) {
          return { verses: [{ verse_key: '1:1' }, { verse_key: '1:2' }] };
        }
        if (path.startsWith('/verses/by_chapter/')) {
          return query.page === '2'
            ? {
                verses: [{ verse_key: '1:3', text_uthmani: 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' }],
                pagination: { next_page: null },
              }
            : {
                verses: [
                  { verse_key: '1:1', text_uthmani: 'بِسْمِ' },
                  { verse_key: '1:2', text_uthmani: 'ٱللَّهِ' },
                ],
                pagination: { next_page: 2 },
              };
        }
        if (path.startsWith('/verses/by_juz/')) {
          return query.page === '2'
            ? { verses: [{ verse_key: '2:3' }], pagination: { next_page: null } }
            : {
                verses: [{ verse_key: '2:1' }, { verse_key: '2:2' }],
                pagination: { next_page: 2 },
              };
        }
        return { verse: { verse_key: '2:255', page_number: 42, juz_number: 3 } };
      },
    },
    cache: new ContentCache({ ttlSeconds: 60, maxEntries: 100 }),
  } as unknown as ContentRouteDeps;
  return { content, calls };
}

describe('createQuranMeta', () => {
  it('returns 114 verse counts and caches the upstream call', async () => {
    const { content, calls } = fakeContent();
    const meta = createQuranMeta(content);
    const a = await meta.verseCounts();
    const b = await meta.verseCounts();
    expect(a).toHaveLength(114);
    expect(a[0]).toBe(3);
    expect(b).toEqual(a);
    expect(calls.filter((c) => c === '/chapters')).toHaveLength(1);
  });

  it('reads page keys and the page of a verse', async () => {
    const { content } = fakeContent();
    const meta = createQuranMeta(content);
    expect(await meta.pageKeys(1)).toEqual(['1:1', '1:2']);
    expect(await meta.pageOf('2:255')).toBe(42);
  });

  it('counts letters per ayah of a chapter, following the pagination', async () => {
    const { content, calls } = fakeContent();
    const meta = createQuranMeta(content);
    expect(await meta.letterCounts(1)).toEqual([3, 4, 12]);
    expect(calls.filter((c) => c === '/verses/by_chapter/1')).toHaveLength(2);
  });

  it('reads the juz of a verse', async () => {
    const { content } = fakeContent();
    expect(await createQuranMeta(content).juzOf('2:255')).toBe(3);
  });

  it('reads every verse key of a juz, following the pagination, and caches it', async () => {
    const { content, calls } = fakeContent();
    const meta = createQuranMeta(content);
    expect(await meta.juzKeys(1)).toEqual(['2:1', '2:2', '2:3']);
    expect(await meta.juzKeys(1)).toEqual(['2:1', '2:2', '2:3']);
    expect(calls.filter((c) => c === '/verses/by_juz/1')).toHaveLength(2);
  });
});

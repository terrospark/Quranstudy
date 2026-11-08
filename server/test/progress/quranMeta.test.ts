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
      get: async (path: string) => {
        calls.push(path);
        if (path === '/chapters') {
          return {
            chapters: Array.from({ length: 114 }, (_, i) => ({ id: i + 1, verses_count: i + 3 })),
          };
        }
        if (path.startsWith('/verses/by_page/')) {
          return { verses: [{ verse_key: '1:1' }, { verse_key: '1:2' }] };
        }
        return { verse: { verse_key: '2:255', page_number: 42 } };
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
});

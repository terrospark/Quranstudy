import type { ContentRouteDeps } from '../content/routes.js';

/** Static Quran structure (surah sizes, mushaf pages) from the content API, cached. */
export interface QuranMeta {
  /** Number of ayahs in each surah, index 0 = surah 1. */
  verseCounts(): Promise<number[]>;
  /** Verse keys on a mushaf page, in reading order. */
  pageKeys(page: number): Promise<string[]>;
  /** The mushaf page a verse is on. */
  pageOf(key: string): Promise<number>;
}

type UpstreamBody = {
  chapters?: { id: number; verses_count: number }[];
  verses?: { verse_key: string }[];
  verse?: { page_number?: unknown };
} | null;

export function createQuranMeta(content: ContentRouteDeps): QuranMeta {
  const { client, cache } = content;

  async function load<T>(
    path: string,
    query: Record<string, string>,
    pick: (body: UpstreamBody) => T,
  ) {
    const key = client.buildUrl(path, query);
    const { value } = await cache.getOrLoad(key, async () =>
      pick((await client.get(path, query)) as UpstreamBody),
    );
    return value;
  }

  return {
    verseCounts: () =>
      load('/chapters', {}, (b): number[] => {
        const counts = b?.chapters ?? [];
        const out: number[] = [];
        for (const c of counts) out[c.id - 1] = c.verses_count;
        if (out.length !== 114 || out.some((n) => !Number.isInteger(n) || n < 1)) {
          throw new Error('unexpected chapters response');
        }
        return out;
      }),
    pageKeys: (page) =>
      load(`/verses/by_page/${page}`, { per_page: '50' }, (b): string[] => {
        const verses = b?.verses ?? [];
        if (verses.length === 0) throw new Error('unexpected page response');
        return verses.map((v) => v.verse_key);
      }),
    pageOf: (key) =>
      load(`/verses/by_key/${key}`, {}, (b): number => {
        const p = b?.verse?.page_number;
        if (!Number.isInteger(p)) throw new Error('unexpected verse response');
        return p as number;
      }),
  };
}

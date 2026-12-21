import type { ContentRouteDeps } from '../content/routes.js';
import { countLetters } from './letters.js';

/** Static Quran structure (surah sizes, mushaf pages) from the content API, cached. */
export interface QuranMeta {
  /** Number of ayahs in each surah, index 0 = surah 1. */
  verseCounts(): Promise<number[]>;
  /** Verse keys on a mushaf page, in reading order. */
  pageKeys(page: number): Promise<string[]>;
  /** The mushaf page a verse is on. */
  pageOf(key: string): Promise<number>;
  /** The juz (1-30) a verse is in. */
  juzOf(key: string): Promise<number>;
  /** Every verse key of a juz, in reading order. */
  juzKeys(juz: number): Promise<string[]>;
  /** Arabic letters in each ayah of a surah, index 0 = ayah 1 (for reading points). */
  letterCounts(chapter: number): Promise<number[]>;
}

type UpstreamBody = {
  chapters?: { id: number; verses_count: number }[];
  verses?: { verse_key: string; text_uthmani?: unknown }[];
  verse?: { page_number?: unknown; juz_number?: unknown };
  pagination?: { next_page?: unknown };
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
    juzOf: (key) =>
      load(`/verses/by_key/${key}`, {}, (b): number => {
        const j = b?.verse?.juz_number;
        if (!Number.isInteger(j) || (j as number) < 1 || (j as number) > 30) {
          throw new Error('unexpected verse response');
        }
        return j as number;
      }),
    juzKeys: async (juz) => {
      const out: string[] = [];
      let page: number | null = 1;
      while (page !== null) {
        const got: { keys: string[]; next: number | null } = await load(
          `/verses/by_juz/${juz}`,
          { per_page: '50', page: String(page) },
          (b) => {
            const verses = b?.verses ?? [];
            if (verses.length === 0) throw new Error('unexpected juz response');
            const next = b?.pagination?.next_page;
            return {
              keys: verses.map((v) => v.verse_key),
              next: Number.isInteger(next) ? (next as number) : null,
            };
          },
        );
        out.push(...got.keys);
        page = got.next !== null && got.next > page ? got.next : null;
      }
      return out;
    },
    letterCounts: async (chapter) => {
      const out: number[] = [];
      let page: number | null = 1;
      while (page !== null) {
        const got: { counts: number[]; next: number | null } = await load(
          `/verses/by_chapter/${chapter}`,
          { fields: 'text_uthmani', per_page: '50', page: String(page) },
          (b) => {
            const verses = b?.verses ?? [];
            if (verses.length === 0) throw new Error('unexpected chapter response');
            const next = b?.pagination?.next_page;
            return {
              counts: verses.map((v) =>
                countLetters(typeof v.text_uthmani === 'string' ? v.text_uthmani : ''),
              ),
              next: Number.isInteger(next) ? (next as number) : null,
            };
          },
        );
        out.push(...got.counts);
        page = got.next !== null && got.next > page ? got.next : null;
      }
      return out;
    },
  };
}

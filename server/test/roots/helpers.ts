import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const MINI_CORPUS = readFileSync(
  join(import.meta.dirname, 'fixtures/mini.corpus.txt'),
  'utf8',
);

const GLOSS: Record<string, string[]> = {
  '1:1': ['In (the) name', '(of) Allah', 'the Most Gracious', 'the Most Merciful'],
  '1:2': ['All praises and thanks', '(be) to Allah', 'the Lord', 'of the universe'],
};

/** A fake QF content client: Al-Fatiha words with glosses and an end marker per verse. */
export function fakeQf(opts: { shift?: boolean } = {}) {
  const calls: { path: string; query: Record<string, string> }[] = [];
  return {
    calls,
    async get(path: string, query: Record<string, string> = {}): Promise<unknown> {
      calls.push({ path, query });
      if (path !== '/verses/by_chapter/1') return { verses: [], pagination: { next_page: null } };
      return {
        verses: Object.entries(GLOSS).map(([verse_key, glosses]) => ({
          verse_key,
          words: [
            ...glosses.map((text, i) => ({
              // `shift` moves every position by one, like a numbering mismatch would.
              position: i + 1 + (opts.shift ? 1 : 0),
              char_type_name: 'word',
              translation: { text },
            })),
            {
              position: glosses.length + 1 + (opts.shift ? 1 : 0),
              char_type_name: 'end',
              translation: { text: '(1)' },
            },
          ],
        })),
        pagination: { next_page: null },
      };
    },
  };
}

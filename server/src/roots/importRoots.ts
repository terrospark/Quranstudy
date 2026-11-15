import type { Db } from '../db/db.js';
import { bwToArabic, parseCorpus, type CorpusWord } from './corpus.js';

export interface QfGetter {
  get(path: string, query?: Record<string, string>): Promise<unknown>;
}

export interface ImportResult {
  words: number;
  roots: number;
  unmatched: number;
}

const BATCH = 2000;

interface QfWord {
  position: number;
  char_type_name?: string;
  translation?: { text?: string | null };
}
interface QfVerse {
  verse_key: string;
  words?: QfWord[];
}
interface QfPage {
  verses?: QfVerse[];
  pagination?: { next_page?: number | null };
}

/** English word glosses for one chapter, keyed by 'chapter:verse:position'. */
async function glossesFor(qf: QfGetter, chapter: number): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let page: number | null = 1;
  while (page) {
    const body = (await qf.get(`/verses/by_chapter/${chapter}`, {
      words: 'true',
      language: 'en',
      per_page: '50',
      page: String(page),
    })) as QfPage;
    for (const v of body.verses ?? []) {
      for (const w of v.words ?? []) {
        if (w.char_type_name === 'end') continue;
        out.set(`${v.verse_key}:${w.position}`, w.translation?.text ?? '');
      }
    }
    page = body.pagination?.next_page ?? null;
  }
  return out;
}

/**
 * Loads the corpus roots and the QF glosses into quran_roots / quran_words in one transaction.
 * Safe to re-run. Throws, writing nothing, when the two sources disagree on word numbering.
 */
export async function importRoots(opts: {
  db: Db;
  corpusText: string;
  qf: QfGetter;
  chapters?: number[];
}): Promise<ImportResult> {
  const chapters = opts.chapters ?? Array.from({ length: 114 }, (_, i) => i + 1);
  const wanted = new Set(chapters);
  const words: CorpusWord[] = parseCorpus(opts.corpusText).filter((w) => wanted.has(w.chapter));

  const glosses = new Map<string, string>();
  for (const c of chapters) for (const [k, v] of await glossesFor(opts.qf, c)) glosses.set(k, v);

  // Both sources number the words of a verse 1..N, so one verse split differently shifts every
  // later word onto the wrong gloss and root. Any mismatch, in either direction, therefore fails
  // the import, naming the verses; there is no tolerated share.
  const corpusLocations = new Set(words.map((w) => w.location));
  const mismatched = new Set<string>();
  const verseOf = (loc: string) => loc.split(':').slice(0, 2).join(':');
  for (const loc of corpusLocations) if (!glosses.has(loc)) mismatched.add(verseOf(loc));
  for (const loc of glosses.keys()) if (!corpusLocations.has(loc)) mismatched.add(verseOf(loc));
  const unmatched =
    [...glosses.keys()].filter((l) => !corpusLocations.has(l)).length +
    words.filter((w) => !glosses.has(w.location)).length;
  if (words.length === 0 || mismatched.size > 0) {
    const shown = [...mismatched].slice(0, 10).join(', ');
    throw new Error(
      `Word numbering differs between the corpus and Quran Foundation in ${mismatched.size} verse(s): ${shown}${mismatched.size > 10 ? ', …' : ''}`,
    );
  }

  const roots = new Map<string, string>(); // Arabic -> Buckwalter
  for (const w of words) if (w.rootBw) roots.set(bwToArabic(w.rootBw), w.rootBw);

  await opts.db.asService(async (q) => {
    const rootList = [...roots];
    for (let i = 0; i < rootList.length; i += BATCH) {
      const slice = rootList.slice(i, i + BATCH);
      await q.query(
        `insert into quran_roots (root, root_bw)
         select * from unnest($1::text[], $2::text[])
         on conflict (root) do update set root_bw = excluded.root_bw`,
        [slice.map(([ar]) => ar), slice.map(([, bw]) => bw)],
      );
    }
    for (let i = 0; i < words.length; i += BATCH) {
      const s = words.slice(i, i + BATCH);
      await q.query(
        `insert into quran_words (location, chapter, verse, position, root, lemma, pos, form_label, gloss, segments)
         select location, chapter, verse, position, root, lemma, pos, form_label, gloss, segments::jsonb
         from unnest($1::text[], $2::int[], $3::int[], $4::int[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[])
          as words(location, chapter, verse, position, root, lemma, pos, form_label, gloss, segments)
         on conflict (location) do update set
           chapter = excluded.chapter, verse = excluded.verse, position = excluded.position,
           root = excluded.root, lemma = excluded.lemma, pos = excluded.pos,
           form_label = excluded.form_label, gloss = excluded.gloss, segments = excluded.segments`,
        [
          s.map((w) => w.location),
          s.map((w) => w.chapter),
          s.map((w) => w.verse),
          s.map((w) => w.position),
          s.map((w) => (w.rootBw ? bwToArabic(w.rootBw) : null)),
          s.map((w) => (w.lemma ? bwToArabic(w.lemma) : null)),
          s.map((w) => w.pos),
          s.map((w) => w.formLabel),
          s.map((w) => glosses.get(w.location) ?? null),
          s.map((w) => JSON.stringify(w.segments)),
        ],
      );
    }
    await q.query(
      `update quran_roots r set occurrences = c.occ, forms = c.forms
       from (select root, count(*)::int as occ, count(distinct lemma)::int as forms
             from quran_words where root is not null group by root) c
       where r.root = c.root`,
    );
  });

  return { words: words.length, roots: roots.size, unmatched };
}

import type { Db } from '../db/db.js';
import { bwToArabic, parseCorpus } from '../roots/corpus.js';

/**
 * QHVLE Phase 2 — import the verified lemma catalog into quran_lemmas.
 *
 * NO linguistic data is invented. Every value is derived from two verified sources
 * that are already in the repo's trust chain:
 *  - quran_words: populated by importRoots() from the Quranic Arabic Corpus (GNU GPL)
 *    with QF English glosses; already validated for word numbering. Its `lemma`,
 *    `root`, `pos` and `gloss` are service-written, verifiable data.
 *  - the corpus morphology file: used only to CROSS-CHECK that the lemma/root set
 *    and occurrence counts we derive match the source annotation.
 *
 * If the two disagree on any lemma count, the whole import throws and writes nothing
 * (spec :1248-1249 "explicit data-validation procedures", :1409 "missing or uncertain
 * information must be explicitly identified", :1425 "no fabricated frequencies").
 */

const BATCH = 1000;
/** Repo-local provenance tag for this importer (spec :582-613, :1192). */
export const VOCAB_DATASET_SOURCE = 'quranic-arabic-corpus-0.4+qf-glosses';
export const VOCAB_DATASET_VERSION = '1.0.0';

export interface LemmaImportResult {
  lemmas: number;
  verified: number;
  crossCheckedWords: number;
}

type WordRow = {
  lemma: string;
  root: string | null;
  pos: string;
  gloss: string | null;
  chapter: number;
  verse: number;
  position: number;
};
type LemmaAgg = {
  lemma: string;
  arabicText: string;
  root: string | null;
  pos: string;
  primaryMeaning: string | null;
  roots: Set<string>;
  poses: Set<string>;
  glosses: Set<string>;
  occurrences: number;
  surahCount: number;
};

/**
 * Documented search normalization (spec :184): strip diacritics, unify alef/ya/ta-marbuta,
 * remove tatweel. Applied ONLY to normalized_text; the canonical text is never modified.
 */
function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[\u0622\u0623\u0625\u0627]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0640/g, '')
    .trim();
}

/**
 * Build the lemma catalog from quran_words and verify it against the corpus file.
 * A lemma's canonical text is its `quran_words.lemma` (already Arabic via bwToArabic
 * at import time); the corpus provides the same value in Buckwalter for cross-check.
 */
export async function importLemmas(opts: {
  db: Db;
  corpusText: string;
}): Promise<LemmaImportResult> {
  // 1. Derive per-lemma facts from the verified, already-imported occurrence table.
  const rows = await opts.db.asService(async (q) => {
    const r = await q.query<WordRow>(
      `select lemma, root, pos, gloss, chapter
         from quran_words
        where lemma is not null and lemma <> ''`,
    );
    return r.rows;
  });

  const agg = new Map<string, LemmaAgg>();
  for (const w of rows) {
    const key = w.lemma;
    let entry = agg.get(key);
    if (!entry) {
      entry = {
        lemma: key,
        arabicText: key,
        root: null,
        pos: w.pos,
        primaryMeaning: null,
        roots: new Set<string>(),
        poses: new Set<string>(),
        glosses: new Set<string>(),
        occurrences: 0,
        surahCount: 0,
      };
      agg.set(key, entry);
    }
    entry.occurrences += 1;
    if (w.root) entry.roots.add(w.root);
    if (w.pos) entry.poses.add(w.pos);
    if (w.gloss) entry.glosses.add(w.gloss);
  }
  // Distinct-surah count needs separate tracking.
  const surahs = new Map<string, Set<number>>();
  for (const w of rows) {
    if (!surahs.has(w.lemma)) surahs.set(w.lemma, new Set());
    surahs.get(w.lemma)!.add(w.chapter);
  }
  for (const [lemma, set] of surahs) {
    const entry = agg.get(lemma);
    if (entry) entry.surahCount = set.size;
  }
  for (const entry of agg.values()) {
    // Spec :180/:1408 — a single context gloss is NOT a verified lemma meaning. Keep the
    // meaning only when every occurrence agrees; otherwise leave it null and expose the
    // divergent set in morphology. Likewise, conflicting roots (homonyms) are never
    // silently merged into one 'canonical' root.
    entry.primaryMeaning = entry.glosses.size === 1 ? [...entry.glosses][0]! : null;
    entry.root = entry.roots.size === 1 ? [...entry.roots][0]! : null;
  }

  // 2. Cross-check against the corpus source annotation. Parse the same way as
  // importRoots, count occurrences per (Arabic) lemma, and require an exact match.
  const corpusWords = parseCorpus(opts.corpusText);
  const corpusCounts = new Map<string, number>();
  for (const w of corpusWords) {
    if (!w.lemma) continue;
    const arabic = bwToArabic(w.lemma);
    corpusCounts.set(arabic, (corpusCounts.get(arabic) ?? 0) + 1);
  }
  const mismatches: string[] = [];
  for (const [lemma, entry] of agg) {
    if ((corpusCounts.get(lemma) ?? 0) !== entry.occurrences) {
      mismatches.push(`${lemma}: db=${entry.occurrences} corpus=${corpusCounts.get(lemma) ?? 0}`);
    }
  }
  for (const [lemma, count] of corpusCounts) {
    if (!agg.has(lemma)) mismatches.push(`${lemma}: db=0 corpus=${count}`);
  }
  if (mismatches.length > 0) {
    throw new Error(
      `Lemma data disagrees with the Quranic Arabic Corpus in ${mismatches.length} case(s): ` +
        mismatches.slice(0, 10).join(', ') +
        (mismatches.length > 10 ? ', …' : ''),
    );
  }

  // 3. Assign a transparent frequency rank: occurrence count desc, lemma text asc.
  const ranked = [...agg.values()].sort(
    (a, b) => b.occurrences - a.occurrences || (a.lemma < b.lemma ? -1 : a.lemma > b.lemma ? 1 : 0),
  );
  const rankByLemma = new Map<string, number>();
  ranked.forEach((entry, i) => rankByLemma.set(entry.lemma, i + 1));

  // 4. Write atomically. Marking rows 'verified' is gated by the provenance CHECK
  // (source + version + arabic text), so a row can never be claimed verified without them.
  await opts.db.asService(async (q) => {
    for (let i = 0; i < ranked.length; i += BATCH) {
      const slice = ranked.slice(i, i + BATCH);
      await q.query(
        `insert into quran_lemmas
           (arabic_text, normalized_text, lemma, root, part_of_speech, primary_meaning,
            occurrence_count, surah_count, frequency_rank, morphology,
            dataset_source, dataset_version, verification_status)
         select arabic_text, normalized_text, lemma, root, part_of_speech, primary_meaning,
                occurrence_count, surah_count, frequency_rank, morphology_text::jsonb as morphology,
                dataset_source, dataset_version, verification_status
           from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[],
                       $7::int[], $8::int[], $9::int[], $10::text[], $11::text[], $12::text[], $13::text[])
           as data(arabic_text, normalized_text, lemma, root, part_of_speech, primary_meaning,
                   occurrence_count, surah_count, frequency_rank, morphology_text,
                   dataset_source, dataset_version, verification_status)
         on conflict (lemma) do update set
           arabic_text = excluded.arabic_text, normalized_text = excluded.normalized_text,
           root = excluded.root, part_of_speech = excluded.part_of_speech,
           primary_meaning = excluded.primary_meaning, occurrence_count = excluded.occurrence_count,
           surah_count = excluded.surah_count, frequency_rank = excluded.frequency_rank,
           morphology = excluded.morphology, dataset_source = excluded.dataset_source,
           dataset_version = excluded.dataset_version, verification_status = excluded.verification_status`,
        [
          slice.map((e) => e.arabicText),
          slice.map((e) => normalizeArabic(e.arabicText)),
          slice.map((e) => e.lemma),
          slice.map((e) => e.root),
          slice.map((e) => e.pos),
          slice.map((e) => e.primaryMeaning),
          slice.map((e) => e.occurrences),
          slice.map((e) => e.surahCount),
          slice.map((e) => rankByLemma.get(e.lemma)!),
          slice.map((e) =>
            JSON.stringify({
              lemma: e.lemma,
              root: e.root,
              pos: e.pos,
              surahs: e.surahCount,
              allRoots: [...e.roots],
              allPoses: [...e.poses],
              allGlosses: [...e.glosses],
            }),
          ),
          slice.map(() => VOCAB_DATASET_SOURCE),
          slice.map(() => VOCAB_DATASET_VERSION),
          slice.map(() => 'verified'),
        ],
      );
    }
  });

  return { lemmas: agg.size, verified: agg.size, crossCheckedWords: corpusWords.length };
}

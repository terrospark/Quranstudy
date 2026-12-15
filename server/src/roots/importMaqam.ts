import type { Db } from '../db/db.js';
import type { QfGetter } from './importRoots.js';
import { buildLayer1And2Graph, normalizeArabic, parseMaqam, type MaqamWord } from './maqam.js';

export interface MaqamImportResult {
  words: number;
  roots: number;
  lemmas: number;
  knowledgeNodes: number;
  knowledgeEdges: number;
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
 * Loads verified MAQAM (CC BY 4.0) morphology + QF English glosses into quran_roots,
 * quran_words, quran_lemmas, and Layer 1–2 knowledge_nodes/edges/word_knowledge_nodes
 * in one atomic transaction. Throws, writing nothing, on any word-numbering mismatch.
 */
export async function importMaqam(opts: {
  db: Db;
  maqamText: string;
  qf: QfGetter;
  datasetVersion?: string;
  chapters?: number[];
}): Promise<MaqamImportResult> {
  const datasetVersion = opts.datasetVersion ?? '1.0';
  const chapters = opts.chapters ?? Array.from({ length: 114 }, (_, i) => i + 1);
  const wanted = new Set(chapters);
  const words: MaqamWord[] = parseMaqam(opts.maqamText).filter((w) => wanted.has(w.chapter));

  const glosses = new Map<string, string>();
  for (const c of chapters) for (const [k, v] of await glossesFor(opts.qf, c)) glosses.set(k, v);

  // Zero-mismatch invariant: MAQAM and QF must agree on every word location in every chapter.
  const maqamLocations = new Set(words.map((w) => w.location));
  const mismatched = new Set<string>();
  const verseOf = (loc: string) => loc.split(':').slice(0, 2).join(':');
  for (const loc of maqamLocations) if (!glosses.has(loc)) mismatched.add(verseOf(loc));
  for (const loc of glosses.keys()) if (!maqamLocations.has(loc)) mismatched.add(verseOf(loc));

  if (words.length === 0 || mismatched.size > 0) {
    const shown = [...mismatched].slice(0, 10).join(', ');
    throw new Error(
      `Word numbering differs between MAQAM and Quran Foundation in ${mismatched.size} verse(s): ${shown}${mismatched.size > 10 ? ', …' : ''}`,
    );
  }

  const roots = new Map<string, string>();
  for (const w of words) {
    if (w.rootArabic && w.rootBw) roots.set(w.rootArabic, w.rootBw);
  }

  // Aggregate verified lemma statistics from MAQAM + QF glosses.
  const lemmaStats = new Map<
    string,
    {
      lemma: string;
      root: string | null;
      pos: string;
      gloss: string | null;
      occurrences: number;
      chapters: Set<number>;
      wazns: Set<string>;
    }
  >();
  for (const w of words) {
    if (!w.lemma) continue;
    const g = glosses.get(w.location) || null;
    const cur = lemmaStats.get(w.lemma);
    if (cur) {
      cur.occurrences += 1;
      cur.chapters.add(w.chapter);
      if (w.wazn) cur.wazns.add(w.wazn);
      if (!cur.gloss && g) cur.gloss = g;
    } else {
      lemmaStats.set(w.lemma, {
        lemma: w.lemma,
        root: w.rootArabic,
        pos: w.pos,
        gloss: g,
        occurrences: 1,
        chapters: new Set([w.chapter]),
        wazns: new Set(w.wazn ? [w.wazn] : []),
      });
    }
  }
  const rankedLemmas = [...lemmaStats.values()].sort(
    (a, b) => b.occurrences - a.occurrences || a.lemma.localeCompare(b.lemma),
  );

  const graph = buildLayer1And2Graph(words);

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
      const slice = words.slice(i, i + BATCH);
      await q.query(
        `insert into quran_words
           (location, chapter, verse, position, root, lemma, pos, form_label, gloss,
            segments, imlaei_text, wazn, verb_form, clitics, maqam_features,
            dataset_source, dataset_version)
         select * from unnest(
           $1::text[], $2::int[], $3::int[], $4::int[], $5::text[], $6::text[],
           $7::text[], $8::text[], $9::text[], $10::jsonb[], $11::text[], $12::text[],
           $13::text[], $14::jsonb[], $15::jsonb[], $16::text[], $17::text[]
         )
         on conflict (location) do update set
           root = excluded.root,
           lemma = excluded.lemma,
           pos = excluded.pos,
           form_label = excluded.form_label,
           gloss = excluded.gloss,
           segments = excluded.segments,
           imlaei_text = excluded.imlaei_text,
           wazn = excluded.wazn,
           verb_form = excluded.verb_form,
           clitics = excluded.clitics,
           maqam_features = excluded.maqam_features,
           dataset_source = excluded.dataset_source,
           dataset_version = excluded.dataset_version`,
        [
          slice.map((w) => w.location),
          slice.map((w) => w.chapter),
          slice.map((w) => w.verse),
          slice.map((w) => w.position),
          slice.map((w) => w.rootArabic),
          slice.map((w) => w.lemma),
          slice.map((w) => w.pos),
          slice.map((w) => w.formLabel),
          slice.map((w) => glosses.get(w.location) ?? ''),
          slice.map((w) => JSON.stringify(w.segments)),
          slice.map((w) => w.imlaeiText),
          slice.map((w) => w.wazn),
          slice.map((w) => w.verbForm),
          slice.map((w) => JSON.stringify(w.clitics)),
          slice.map((w) => JSON.stringify(w.features)),
          slice.map(() => 'MAQAM'),
          slice.map(() => datasetVersion),
        ],
      );
    }

    await q.query(
      `update quran_roots r set
         occurrences = stats.occ,
         forms = stats.forms
       from (
         select root,
                count(*)::int as occ,
                count(distinct lemma)::int as forms
           from quran_words
          where root is not null
          group by root
       ) stats
       where r.root = stats.root`,
    );

    for (let i = 0; i < rankedLemmas.length; i += BATCH) {
      const slice = rankedLemmas.slice(i, i + BATCH);
      await q.query(
        `insert into quran_lemmas
           (arabic_text, normalized_text, lemma, root, primary_meaning, part_of_speech,
            occurrence_count, surah_count, frequency_rank, morphology,
            dataset_source, dataset_version, verification_status)
         select * from unnest(
           $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[],
           $7::int[], $8::int[], $9::int[], $10::jsonb[], $11::text[], $12::text[], $13::text[]
         )
         on conflict (lemma) do update set
           arabic_text = excluded.arabic_text,
           normalized_text = excluded.normalized_text,
           root = excluded.root,
           primary_meaning = coalesce(excluded.primary_meaning, quran_lemmas.primary_meaning),
           part_of_speech = excluded.part_of_speech,
           occurrence_count = excluded.occurrence_count,
           surah_count = excluded.surah_count,
           frequency_rank = excluded.frequency_rank,
           morphology = excluded.morphology,
           dataset_source = excluded.dataset_source,
           dataset_version = excluded.dataset_version,
           verification_status = 'verified'`,
        [
          slice.map((l) => l.lemma),
          slice.map((l) => normalizeArabic(l.lemma)),
          slice.map((l) => l.lemma),
          slice.map((l) => l.root),
          slice.map((l) => l.gloss),
          slice.map((l) => l.pos),
          slice.map((l) => l.occurrences),
          slice.map((l) => l.chapters.size),
          slice.map((_, idx) => i + idx + 1),
          slice.map((l) => JSON.stringify({ wazns: [...l.wazns] })),
          slice.map(() => 'MAQAM'),
          slice.map(() => datasetVersion),
          slice.map(() => 'verified'),
        ],
      );
    }

    for (let i = 0; i < graph.nodes.length; i += BATCH) {
      const slice = graph.nodes.slice(i, i + BATCH);
      await q.query(
        `insert into knowledge_nodes
           (id, layer, node_type, arabic_label, child_label_key, classical_label_key,
            corpus_occurrences, metadata)
         select * from unnest(
           $1::text[], $2::smallint[], $3::text[], $4::text[], $5::text[], $6::text[],
           $7::int[], $8::jsonb[]
         )
         on conflict (id) do update set
           arabic_label = excluded.arabic_label,
           corpus_occurrences = excluded.corpus_occurrences,
           metadata = excluded.metadata`,
        [
          slice.map((n) => n.id),
          slice.map((n) => n.layer),
          slice.map((n) => n.nodeType),
          slice.map((n) => n.arabicLabel),
          slice.map((n) => n.childLabelKey),
          slice.map((n) => n.classicalLabelKey),
          slice.map((n) => n.corpusOccurrences),
          slice.map((n) => JSON.stringify(n.metadata)),
        ],
      );
    }

    for (let i = 0; i < graph.edges.length; i += BATCH) {
      const slice = graph.edges.slice(i, i + BATCH);
      await q.query(
        `insert into knowledge_edges (parent_id, child_id, fire_weight)
         select * from unnest($1::text[], $2::text[], $3::numeric[])
         on conflict (parent_id, child_id) do update set fire_weight = excluded.fire_weight`,
        [slice.map((e) => e.parentId), slice.map((e) => e.childId), slice.map((e) => e.fireWeight)],
      );
    }

    for (let i = 0; i < graph.wordLinks.length; i += BATCH) {
      const slice = graph.wordLinks.slice(i, i + BATCH);
      await q.query(
        `insert into word_knowledge_nodes (location, node_id, is_core)
         select * from unnest($1::text[], $2::text[], $3::boolean[])
         on conflict (location, node_id) do update set is_core = excluded.is_core`,
        [slice.map((l) => l.location), slice.map((l) => l.nodeId), slice.map((l) => l.isCore)],
      );
    }
  });

  return {
    words: words.length,
    roots: roots.size,
    lemmas: rankedLemmas.length,
    knowledgeNodes: graph.nodes.length,
    knowledgeEdges: graph.edges.length,
    unmatched: 0,
  };
}

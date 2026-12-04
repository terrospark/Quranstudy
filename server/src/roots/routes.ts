import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/db.js';
import { parseInput } from '../http.js';
import { isValidDate } from '../progress/dates.js';
import { parseWordGrammar, type WordAspect } from './grammar.js';
import { bwToArabic, type CorpusSegment } from './corpus.js';

/** A root needs at least this many occurrences in the Quran to be picked as root of the day. */
export const MIN_ROOT_OCCURRENCES = 3;
const CACHE_CONTROL = 'public, max-age=86400';
const MEANINGS = 4;

const location = z.string().regex(/^\d{1,3}:\d{1,3}:\d{1,3}$/, 'must look like 2:255:3');
const verseKey = z.string().regex(/^\d{1,3}:\d{1,3}$/, 'must look like 2:255');
const letters = z.string().regex(/^[ء-يٱ]{2,6}$/, 'must be 2 to 6 Arabic letters');
// The corpus uses a few Buckwalter orthography marks in converted lemma strings.
const lemma = z
  .string()
  .regex(/^[\u064B-\u065F\u0670\u0621-\u064A\u0671[\]@.,]{1,80}$/, 'must be an Arabic lemma');

/** Little words that only make the same meaning look different ("a reward", "their reward"). */
const LEADING = new Set(
  'a an the and or so then but his her its their our your my to of in on is are was were be will indeed surely from for with by at'.split(
    ' ',
  ),
);

/** "(be) to Allah" -> "allah", "and a reward" -> "reward": brackets and leading little words removed, lower-cased. */
export function cleanGloss(gloss: string): string {
  const words = gloss
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .split(' ');
  // A gloss made only of little words ("He", "and the") is kept as it is.
  if (words.some((w) => !LEADING.has(w))) while (LEADING.has(words[0]!)) words.shift();
  return words.join(' ');
}

/** The most common cleaned glosses first (ties alphabetical), at most `limit` of them. */
export function meaningOf(glosses: (string | null)[], limit = MEANINGS): string[] {
  const counts = new Map<string, number>();
  for (const g of glosses) {
    const c = g ? cleanGloss(g) : '';
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([g]) => g);
}

/** At most this many meanings of the word itself, and this many related words. */
const WORD_MEANINGS = 3;
const SIBLINGS = 4;

export interface Sibling {
  lemma: string;
  meaning: string;
}

/** The corpus writes glosses in lower case; the name of God is written as a name. */
export function properNames(meaning: string): string {
  return meaning.replace(/\ballah\b/gi, 'Allah');
}

/** The root's most frequent other words that have a meaning, most frequent first. */
export function pickSiblings(
  rows: { lemma: string | null; gloss: string | null }[],
  lemma: string,
): Sibling[] {
  const byLemma = new Map<string, (string | null)[]>();
  for (const r of rows) {
    if (!r.lemma || r.lemma === lemma) continue;
    byLemma.set(r.lemma, [...(byLemma.get(r.lemma) ?? []), r.gloss]);
  }
  const out: Sibling[] = [];
  for (const [l, glosses] of [...byLemma].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]),
  )) {
    const meaning = meaningOf(glosses, 1)[0];
    if (meaning) out.push({ lemma: l, meaning: properNames(meaning) });
    if (out.length === SIBLINGS) break;
  }
  return out;
}

/** FNV-1a, 32-bit: a stable hash, so the root of the day is the same for everyone. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const unavailable = {
  error: { code: 'roots_unavailable', message: 'Root data has not been imported yet' },
};

/** Registered when there is no database: every route answers 503. */
export async function rootsUnavailableRoutes(app: FastifyInstance) {
  app.all('/*', async (_req, reply) => reply.status(503).send(unavailable));
}

type Row = Record<string, unknown>;

export async function rootsRoutes(app: FastifyInstance, deps: { db: Db }) {
  const { db } = deps;
  const query = <T extends Row>(sql: string, params: unknown[] = []) =>
    db.asService(async (q) => (await q.query(sql, params)).rows as T[]);

  // Before the data is imported (or the migration applied) every route says so, calmly.
  let confirmedReady = false;
  app.addHook('preHandler', async (_req, reply) => {
    if (!confirmedReady) {
      let ready = false;
      try {
        ready = (await query<{ ok: boolean }>('select exists(select 1 from quran_words) as ok'))[0]!
          .ok;
      } catch (err) {
        if ((err as { code?: string }).code !== '42P01') throw err; // undefined_table
      }
      if (!ready) return reply.status(503).send(unavailable);
      confirmedReady = true;
    }
    void reply.header('cache-control', CACHE_CONTROL);
  });

  app.get('/word/:location', async (req, reply) => {
    const { location: loc } = parseInput(app, z.object({ location }), req.params);
    const data = await db.asService(async (q) => {
      const { rows: wordRows } = await q.query<{
        root: string | null;
        lemma: string | null;
        form_label: string;
        gloss: string | null;
        occurrences: number | null;
        forms: number | null;
      }>(
        `select w.root, w.lemma, w.form_label, w.gloss, r.occurrences, r.forms
         from quran_words w left join quran_roots r on r.root = w.root where w.location = $1`,
        [loc],
      );
      const w = wordRows[0];
      if (!w) return null;
      let root = null;
      let siblings: Sibling[] = [];
      if (w.root) {
        const { rows } = await q.query<{ lemma: string | null; gloss: string | null }>(
          'select lemma, gloss from quran_words where root = $1',
          [w.root],
        );
        root = {
          letters: w.root,
          occurrences: w.occurrences ?? 0,
          forms: w.forms ?? 0,
          meaning: meaningOf(rows.map((r) => r.gloss)).map(properNames),
        };
        if (w.lemma) siblings = pickSiblings(rows, w.lemma);
      }
      // What the word means wherever it appears: the same lemma under the same root only.
      const meanings = w.lemma
        ? meaningOf(
            (
              await q.query<{ gloss: string | null }>(
                `select gloss from quran_words where lemma = $1 and coalesce(root, '') = $2`,
                [w.lemma, w.root ?? ''],
              )
            ).rows.map((g) => g.gloss),
            WORD_MEANINGS,
          ).map(properNames)
        : [];
      return {
        location: loc,
        root,
        lemma: w.lemma,
        formLabel: w.form_label,
        gloss: w.gloss,
        meanings,
        siblings,
      };
    });
    if (!data)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
    return data;
  });

  app.get('/grammar/:location', async (req, reply) => {
    const { location: loc } = parseInput(app, z.object({ location }), req.params);
    const [row] = await query<{ lemma: string | null; segments: unknown }>(
      'select lemma, segments from quran_words where location = $1',
      [loc],
    );
    if (!row) return reply.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
    return { location: loc, lemma: row.lemma, ...parseWordGrammar(segmentsOf(row.segments)) };
  });

  app.get('/lemma/:lemma/occurrences', async (req, reply) => {
    const { lemma: wordLemma } = parseInput(app, z.object({ lemma }), req.params);
    const qs = parseInput(
      app,
      z.object({
        cursor: z.coerce.number().int().min(0).default(0),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      }),
      req.query,
    );
    const rows = await query<{
      location: string;
      chapter: number;
      verse: number;
      chapter_count: number;
      total: number;
      gloss: string | null;
      segments: unknown;
    }>(
      `with matching as (
         select location, chapter, verse, position, gloss, segments
           from quran_words where lemma = $1
       ), counts as (
         select chapter, count(*)::int as chapter_count from matching group by chapter
       )
       select m.location, m.chapter, m.verse, m.gloss, m.segments,
              c.chapter_count, (select count(*)::int from matching) as total
         from matching m join counts c on c.chapter = m.chapter
        order by m.chapter, m.verse, m.position, m.location
        limit $2 offset $3`,
      [wordLemma, qs.limit + 1, qs.cursor],
    );
    if (rows.length === 0 && qs.cursor === 0)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
    const page = rows.slice(0, qs.limit);
    const total = rows[0]?.total ?? 0;
    return {
      lemma: wordLemma,
      total,
      next: rows.length > qs.limit ? String(qs.cursor + qs.limit) : null,
      occurrences: page.map((w) => ({
        chapter: w.chapter,
        verse: w.verse,
        chapterCount: w.chapter_count,
        location: w.location,
        // The corpus forms carry stray punctuation (e.g. "hu,"); keep only Arabic letters and marks.
        word: segmentsOf(w.segments)
          .map((segment) => bwToArabic(segment.form.replace(/^\+|\+$/g, '')))
          .join('')
          .replace(/[^\u0600-\u06FF]/g, ''),
        gloss: w.gloss,
        // Ayah translations come from the same Quran Foundation chapter query as the reader.
        translation: null,
      })),
    };
  });

  app.get('/lemma/:lemma', async (req, reply) => {
    const { lemma: wordLemma } = parseInput(app, z.object({ lemma }), req.params);
    const rows = await query<{
      location: string;
      chapter: number;
      verse: number;
      pos: string;
      segments: unknown;
    }>(
      `select location, chapter, verse, pos, segments from quran_words
       where lemma = $1 order by chapter, verse, position`,
      [wordLemma],
    );
    if (rows.length === 0)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
    const occurrences = rows.map((w) => ({
      location: w.location,
      verseKey: `${w.chapter}:${w.verse}`,
    }));
    const verbs = rows.filter((w) => w.pos === 'V');
    return {
      lemma: wordLemma,
      count: rows.length,
      occurrences,
      paradigm: verbs.length > 0 ? paradigmOf(verbs) : null,
    };
  });

  app.get('/lemma/:lemma/paradigm', async (req, reply) => {
    const { lemma: wordLemma } = parseInput(app, z.object({ lemma }), req.params);
    const rows = await query<{
      location: string;
      chapter: number;
      verse: number;
      pos: string;
      segments: unknown;
    }>(
      `select location, chapter, verse, pos, segments from quran_words
       where lemma = $1 and pos = 'V' order by chapter, verse, position`,
      [wordLemma],
    );
    if (rows.length === 0)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
    return { lemma: wordLemma, forms: paradigmOf(rows) };
  });

  // Every word of one ayah in a single request (the words-and-roots sheet would otherwise ask once per word).
  // The root's meaning is left out here; the word sheet fetches it for the one word that is opened.
  app.get('/ayah/:verseKey', async (req, reply) => {
    const { verseKey: key } = parseInput(app, z.object({ verseKey }), req.params);
    const [chapter, verse] = key.split(':').map(Number);
    const rows = await query<{
      location: string;
      root: string | null;
      lemma: string | null;
      form_label: string;
      gloss: string | null;
      occurrences: number | null;
      forms: number | null;
    }>(
      `select w.location, w.root, w.lemma, w.form_label, w.gloss, r.occurrences, r.forms
       from quran_words w left join quran_roots r on r.root = w.root
       where w.chapter = $1 and w.verse = $2 order by w.position`,
      [chapter, verse],
    );
    if (rows.length === 0)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
    return {
      verseKey: key,
      words: rows.map((w) => ({
        location: w.location,
        root: w.root
          ? {
              letters: w.root,
              occurrences: w.occurrences ?? 0,
              forms: w.forms ?? 0,
              meaning: [] as string[],
            }
          : null,
        lemma: w.lemma,
        formLabel: w.form_label,
        gloss: w.gloss,
      })),
    };
  });

  app.get('/of-the-day', async (req, reply) => {
    const q = parseInput(
      app,
      z.object({
        date: z.string().refine(isValidDate, 'must be a valid YYYY-MM-DD date'),
        chapter: z.coerce.number().int().min(1).max(114).optional(),
      }),
      req.query,
    );
    const data = await db.asService(async (tx) => {
      const pick = async (chapter: number | null) => {
        const { rows: eligible } = await tx.query<{ root: string }>(
          `select r.root from quran_roots r
           where r.occurrences >= $1
             and ($2::int is null or exists (select 1 from quran_words w where w.root = r.root and w.chapter = $2))
           order by r.root`,
          [MIN_ROOT_OCCURRENCES, chapter],
        );
        if (eligible.length === 0) return null;
        return eligible[fnv1a(`${q.date}|${chapter ?? 'all'}`) % eligible.length]!.root;
      };
      const root = (await pick(q.chapter ?? null)) ?? (await pick(null));
      if (!root) return null;
      const { rows: words } = await tx.query<{ location: string; gloss: string | null }>(
        `select location, gloss from quran_words where root = $1
         order by (chapter = $2::int) desc nulls last, chapter, verse, position limit 3`,
        [root, q.chapter ?? null],
      );
      const { rows: glosses } = await tx.query<{ gloss: string | null }>(
        'select gloss from quran_words where root = $1',
        [root],
      );
      return { letters: root, meaning: meaningOf(glosses.map((g) => g.gloss)), words };
    });
    if (!data)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
    return data;
  });

  app.get('/:letters', async (req, reply) => {
    const { letters: root } = parseInput(app, z.object({ letters }), req.params);
    const data = await db.asService(async (tx) => {
      const { rows: rootRows } = await tx.query<{ occurrences: number }>(
        'select occurrences from quran_roots where root = $1',
        [root],
      );
      const r = rootRows[0];
      if (!r) return null;
      const { rows: words } = await tx.query<{
        location: string;
        chapter: number;
        verse: number;
        lemma: string | null;
        form_label: string;
        gloss: string | null;
      }>(
        `select location, chapter, verse, lemma, form_label, gloss from quran_words
         where root = $1 order by chapter, verse, position`,
        [root],
      );
      return { r, words };
    });
    if (!data)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
    const { r, words } = data;
    const groups = new Map<string, typeof words>();
    for (const w of words) {
      const key = `${w.lemma ?? ''}|${w.form_label}`;
      groups.set(key, [...(groups.get(key) ?? []), w]);
    }
    const forms = [...groups.values()]
      .map((g) => ({
        lemma: g[0]!.lemma,
        formLabel: g[0]!.form_label,
        gloss: g[0]!.gloss === null ? null : mostCommon(g.map((w) => w.gloss)),
        count: g.length,
        occurrences: g.map((w) => ({ location: w.location, verseKey: `${w.chapter}:${w.verse}` })),
      }))
      .sort((a, b) => b.count - a.count);
    return {
      letters: root,
      occurrences: r.occurrences,
      meaning: meaningOf(words.map((w) => w.gloss)),
      forms,
    };
  });
}

function mostCommon(values: (string | null)[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v.trim(), (counts.get(v.trim()) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

type ParadigmOccurrence = { location: string; verseKey: string };
type ParadigmForm = {
  aspect: WordAspect;
  person: string;
  gender: string | null;
  number: string | null;
  voice: string | null;
  count: number;
  occurrences: ParadigmOccurrence[];
};

function segmentsOf(value: unknown): CorpusSegment[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (s): s is CorpusSegment =>
      typeof s === 'object' &&
      s !== null &&
      typeof s.form === 'string' &&
      typeof s.tag === 'string' &&
      Array.isArray(s.features) &&
      s.features.every((f: unknown) => typeof f === 'string'),
  );
}

function paradigmOf(
  rows: { location: string; chapter: number; verse: number; segments: unknown }[],
): ParadigmForm[] {
  const groups = new Map<string, ParadigmForm>();
  for (const row of rows) {
    const grammar = parseWordGrammar(segmentsOf(row.segments));
    if (!grammar.aspect || !grammar.person) continue;
    const key = [
      grammar.aspect,
      grammar.person,
      grammar.gender ?? '',
      grammar.number ?? '',
      grammar.voice ?? '',
    ].join('|');
    const group = groups.get(key) ?? {
      aspect: grammar.aspect,
      person: grammar.person,
      gender: grammar.gender,
      number: grammar.number,
      voice: grammar.voice,
      count: 0,
      occurrences: [],
    };
    group.count += 1;
    group.occurrences.push({
      location: row.location,
      verseKey: `${row.chapter}:${row.verse}`,
    });
    groups.set(key, group);
  }
  const personOrder = (person: string) =>
    person.startsWith('1') ? 1 : person.startsWith('2') ? 2 : 3;
  const aspectOrder: Record<WordAspect, number> = { perfect: 0, imperfect: 1, imperative: 2 };
  return [...groups.values()].sort(
    (a, b) =>
      aspectOrder[a.aspect] - aspectOrder[b.aspect] ||
      personOrder(a.person) - personOrder(b.person) ||
      (a.gender ?? '').localeCompare(b.gender ?? '') ||
      (a.number ?? '').localeCompare(b.number ?? '') ||
      (a.voice ?? '').localeCompare(b.voice ?? ''),
  );
}

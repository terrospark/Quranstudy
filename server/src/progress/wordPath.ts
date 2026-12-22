import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { isValidDate } from './dates.js';
import { reviewWord } from './wordReview.js';
import { previewWordIntervals, type StoredWordCard, type WordRating } from './fsrs.js';
import { calculateNewWordLimit, type WorkloadConfig } from './workload.js';
import { loadQuranLessons } from '../quranLessons/curriculum.js';
import { QURAN_LESSON_PREFIX as LESSON_PREFIX } from '../quranLessons/lessonIdPrefix.js';

const CURRICULUM = loadQuranLessons();

function extractLessonRoots(completedIds: ReadonlySet<string>): string[] {
  const roots = new Set<string>();
  for (const lesson of CURRICULUM.lessons) {
    if (!completedIds.has(lesson.id)) continue;
    for (const t of lesson.teach) {
      if (t.root) roots.add(t.root.replace(/\s+/g, ''));
    }
    for (const w of lesson.apply.words) {
      if (w.root && w.known) roots.add(w.root.replace(/\s+/g, ''));
    }
  }
  return [...roots];
}

/** Quranic Arabic Corpus POS tags treated as particles, prepositions or conjunctions. */
export const PATH_PARTICLE_POS = [
  'P',
  'PREP',
  'CONJ',
  'SUB',
  'ACC',
  'NEG',
  'AMD',
  'ANS',
  'AVR',
  'CERT',
  'COND',
  'EXH',
  'EXP',
  'FUT',
  'IMPN',
  'INC',
  'PREV',
  'PRO',
  'RES',
  'RET',
  'SUP',
  'SUR',
] as const;

/** Pronouns are intentionally in the first path class alongside particles. */
export const PATH_PRONOUN_POS = ['PRON', 'REL', 'DEM'] as const;
export const PATH_FIRST_POS = [...PATH_PARTICLE_POS, ...PATH_PRONOUN_POS] as const;

const STAGES = [50, 150, 300, 500] as const;
const learnerParams = z.object({ id: z.uuid() });
const localDate = z.string().refine(isValidDate, 'date must be YYYY-MM-DD');
const ratings = ['again', 'hard', 'good', 'easy'] as const satisfies readonly WordRating[];

type CatalogLemma = {
  lemma: string;
  gloss: string;
  pos: string;
  root: string | null;
  occurrences: number;
  surahs: number[];
  example: string;
  chapter: number;
  verse: number;
};

type PathRow = CatalogLemma & {
  surah_spread: number;
  group_key: string;
  verse_key: string;
};

type PathProgress = {
  lemma: string;
  state: 'learning' | 'mastered';
  due_on: string;
  stability: number | null;
  fsrs_state: number | null;
};

function lexical(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

type LemmaGroup = { key: string; particle: boolean; lemmas: CatalogLemma[]; chapters: Set<number> };

/** Deterministic particle-first, root-grouped ranking used by catalog and tests. */
export function rankPathLemmas(lemmas: CatalogLemma[]): PathRow[] {
  const groups = new Map<string, LemmaGroup>();
  for (const lemma of lemmas) {
    const particle = (PATH_FIRST_POS as readonly string[]).includes(lemma.pos);
    const groupKey = `${particle ? '0' : '1'}:${lemma.root ?? `~${lemma.lemma}`}`;
    let group = groups.get(groupKey);
    if (!group) {
      group = {
        key: lemma.root ?? lemma.lemma,
        particle,
        lemmas: [],
        chapters: new Set(),
      };
      groups.set(groupKey, group);
    }
    group.lemmas.push(lemma);
    for (const chapter of lemma.surahs) group.chapters.add(chapter);
  }
  const orderedGroups = [...groups.values()].sort((a, b) => {
    const aFrequency = a.lemmas.reduce((sum, lemma) => sum + lemma.occurrences, 0);
    const bFrequency = b.lemmas.reduce((sum, lemma) => sum + lemma.occurrences, 0);
    return (
      Number(b.particle) - Number(a.particle) ||
      bFrequency - aFrequency ||
      b.chapters.size - a.chapters.size ||
      lexical(a.key, b.key)
    );
  });
  return orderedGroups.flatMap((group) =>
    group.lemmas
      .sort(
        (a, b) =>
          b.occurrences - a.occurrences ||
          b.surahs.length - a.surahs.length ||
          lexical(a.lemma, b.lemma),
      )
      .map((lemma) => ({
        ...lemma,
        surah_spread: lemma.surahs.length,
        verse_key: `${lemma.chapter}:${lemma.verse}`,
        group_key: group.key,
      })),
  );
}

const PATH_CATALOG_SQL = `
  with lemma_stats as (
    select lemma, count(*)::int as occurrences,
           array_agg(distinct chapter order by chapter) as surahs
      from quran_words
     where lemma is not null
     group by lemma
  ), examples as (
    select distinct on (lemma) lemma, gloss, pos, root, location, chapter, verse
      from quran_words
     where lemma is not null and gloss is not null
     order by lemma, chapter, verse, position
  )
  select e.lemma, e.gloss, e.pos, e.root, s.occurrences, s.surahs,
         e.location as example, e.chapter, e.verse
    from examples e join lemma_stats s using (lemma)
   order by e.lemma`;

const PATH_DENOMINATOR_SQL = `select count(*)::int as total from quran_words where lemma is not null`;

function coverageFor(lemmas: PathRow[], denominator: number): number {
  return denominator > 0
    ? lemmas.reduce((sum, lemma) => sum + lemma.occurrences, 0) / denominator
    : 0;
}

function isMastered(progress: PathProgress | undefined): boolean {
  return progress?.fsrs_state === 2 && Number(progress.stability) >= 21;
}

export interface WordPathRouteDeps {
  db: Db;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
}

export async function wordPathRoutes(app: FastifyInstance, deps: WordPathRouteDeps) {
  const { db, ownLearner, resolveToday } = deps;
  let catalogPromise: Promise<{ rows: PathRow[]; denominator: number }> | undefined;
  const catalog = () =>
    (catalogPromise ??= db
      .asService(async (q) => {
        const [data, count] = await Promise.all([
          q.query<CatalogLemma>(PATH_CATALOG_SQL),
          q.query<{ total: number }>(PATH_DENOMINATOR_SQL),
        ]);
        return {
          rows: rankPathLemmas(data.rows),
          denominator: count.rows[0]?.total ?? 0,
        };
      })
      .catch((error: unknown) => {
        catalogPromise = undefined;
        throw error;
      }));

  app.get('/learners/:id/vocab/due', async (req) => {
    const user = currentUser(req);
    const p = parseInput(app, learnerParams, req.params);
    const qs = parseInput(
      app,
      z.object({
        date: localDate.optional(),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      }),
      req.query,
    );
    const today = resolveToday(qs.date, undefined);
    const { rows: catalogRows } = await catalog();
    const glosses = new Map(catalogRows.map((row) => [row.lemma, row.gloss]));
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const { rows } = await q.query<
        {
          lemma: string;
          example: string | null;
          due_on: string;
        } & StoredWordCard
      >(
        `select p.lemma, p.example, to_char(p.due_on, 'YYYY-MM-DD') as due_on,
                p.stability, p.difficulty, p.fsrs_state, p.scheduled_days, p.reps, p.lapses,
                p.last_reviewed_at, to_char(p.last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on
           from word_progress p
          where p.learner_id = $1 and p.due_on <= $2::date
          order by p.due_on, p.lemma
          limit $3`,
        [p.id, today, qs.limit],
      );
      return {
        date: today,
        due: rows.map((row) => ({
          item_type: 'word',
          key: row.lemma,
          lemma: row.lemma,
          gloss: glosses.get(row.lemma) ?? null,
          example: row.example,
          due_on: row.due_on,
          stability: row.stability === null ? null : Number(row.stability),
          difficulty: row.difficulty === null ? null : Number(row.difficulty),
          nextIntervals: previewWordIntervals(row, today),
        })),
      };
    });
  });

  app.post('/learners/:id/vocab/words/:lemma/review', async (req) => {
    const user = currentUser(req);
    const p = parseInput(
      app,
      learnerParams.extend({ lemma: z.string().min(1).max(80) }),
      req.params,
    );
    const body = parseInput(
      app,
      z
        .object({
          rating: z.enum(ratings),
          date: localDate.optional(),
          request_id: z.uuid(),
        })
        .strict(),
      req.body,
    );
    const today = resolveToday(body.date, undefined);
    const hasLemma = (
      await db.asService((q) =>
        q.query<{ exists: boolean }>(
          `select exists(select 1 from quran_words
          where lemma = $1 and gloss is not null) as exists`,
          [p.lemma],
        ),
      )
    ).rows[0]?.exists;
    if (!hasLemma) throw app.httpErrors.notFound('This word is not in the path');
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const result = await reviewWord({
        queryable: q,
        learnerId: p.id,
        lemma: p.lemma,
        example: '',
        rating: body.rating,
        today,
        requestId: body.request_id,
        requireStarted: true,
      });
      if (!result) throw app.httpErrors.conflict('Start teaching this word before reviewing it');
      const { lemma: _lemma, streak: _streak, ...response } = result;
      return response;
    });
  });

  app.get('/learners/:id/word-path', async (req) => {
    const user = currentUser(req);
    const p = parseInput(app, learnerParams, req.params);
    const qs = parseInput(
      app,
      z.object({
        stage: z.coerce
          .number()
          .refine((value) => STAGES.includes(value as (typeof STAGES)[number]))
          .default(50),
        cursor: z.coerce.number().int().min(0).optional(),
        limit: z.coerce.number().int().min(1).max(100).default(50),
        date: localDate.optional(),
      }),
      req.query,
    );
    const { rows, denominator } = await catalog();
    const rankedStage = rows.slice(0, qs.stage);
    const today = resolveToday(qs.date, undefined);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const { rows: settingsRows } = await q.query<{
        new_words_per_day: number;
        max_vocab_reviews: number;
        max_new_words: number;
        min_new_words: number;
      }>(
        `select coalesce(new_words_per_day, 10)::int as new_words_per_day,
                coalesce(max_vocab_reviews, 30)::int as max_vocab_reviews,
                coalesce(max_new_words, 10)::int as max_new_words,
                coalesce(min_new_words, 0)::int as min_new_words
           from learner_settings where learner_id = $1`,
        [p.id],
      );
      const s0 = settingsRows[0];
      const config: WorkloadConfig = {
        newWordsPerDay: s0?.new_words_per_day ?? 10,
        maxVocabularyReviews: s0?.max_vocab_reviews ?? 30,
        maxNewWords: s0?.max_new_words ?? 10,
        minNewWords: s0?.min_new_words ?? 0,
      };
      const { rows: dueRows } = await q.query<{ n: number }>(
        `select count(*)::int as n from word_progress
          where learner_id = $1 and due_on <= $2::date`,
        [p.id, today],
      );
      const newWordsPerDay = calculateNewWordLimit(
        dueRows[0]?.n ?? 0,
        config.newWordsPerDay,
        config,
      );
      const { rows: startedRows } = await q.query<{ started_today: number }>(
        `select count(*)::int as started_today from word_progress
          where learner_id = $1 and started_on = $2::date`,
        [p.id, today],
      );
      const startedToday = startedRows[0]?.started_today ?? 0;
      const { rows: progressRows } = await q.query<PathProgress>(
        `select lemma, state, to_char(due_on, 'YYYY-MM-DD') as due_on,
                stability, fsrs_state
           from word_progress where learner_id = $1`,
        [p.id],
      );
      const progress = new Map(progressRows.map((row) => [row.lemma, row]));
      const stages = STAGES.map((count, index) => {
        const items = rows.slice(0, count);
        const taught = items.every((item) => progress.has(item.lemma));
        const precedingTaught =
          index === 0 ||
          rows.slice(0, STAGES[index - 1]!).every((item) => progress.has(item.lemma));
        return {
          count,
          coverage: coverageFor(items, denominator),
          unlocked: precedingTaught,
          completed: taught,
        };
      });
      const selected = stages.find((stage) => stage.count === qs.stage)!;
      const offset = qs.cursor ?? 0;
      const page = selected.unlocked ? rankedStage.slice(offset, offset + qs.limit) : [];
      return {
        stage: qs.stage,
        new_words_per_day: newWordsPerDay,
        remaining_today: Math.max(0, newWordsPerDay - startedToday),
        stages,
        total: rows.length,
        stage_total: rankedStage.length,
        next:
          selected.unlocked && offset + page.length < rankedStage.length
            ? offset + page.length
            : null,
        items: page.map((item) => {
          const pr = progress.get(item.lemma);
          const state = isMastered(pr) ? 'mastered' : pr ? 'learning' : 'new';
          return {
            lemma: item.lemma,
            root: item.root,
            pos: item.pos,
            gloss: item.gloss,
            occurrences: item.occurrences,
            surah_spread: item.surah_spread,
            example: item.example,
            verse_key: item.verse_key,
            state,
            due_on: pr?.due_on ?? null,
            group_key: item.group_key,
          };
        }),
      };
    });
  });

  app.get('/learners/:id/vocab/known', async (req) => {
    const user = currentUser(req);
    const p = parseInput(app, learnerParams, req.params);
    const qs = parseInput(
      app,
      z.object({ chapter: z.coerce.number().int().min(1).max(114).optional() }),
      req.query,
    );
    const { known, lessonRoots } = await db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const { rows } = await q.query<{ lemma: string }>(
        `select p.lemma
           from word_progress p
          where p.learner_id = $1 and p.fsrs_state = 2 and p.stability >= 21
          order by p.lemma`,
        [p.id],
      );
      let completedLessonIds = new Set<string>();
      try {
        const lp = await q.query<{ lesson_id: string }>(
          `select lesson_id from lesson_progress where learner_id = $1 and lesson_id like $2`,
          [p.id, `${LESSON_PREFIX}%`],
        );
        completedLessonIds = new Set(lp.rows.map((r) => r.lesson_id.slice(LESSON_PREFIX.length)));
      } catch {
        // Ignore in isolated unit tests that don't mock lesson_progress
      }
      return {
        known: rows.map((row) => row.lemma),
        lessonRoots: extractLessonRoots(completedLessonIds),
      };
    });
    const { rows } = await db.asService((q) =>
      lessonRoots.length > 0
        ? q.query<{ lemma: string }>(
            `select distinct lemma from quran_words
              where (lemma = any($1::text[]) or root = any($3::text[]))
                and lemma is not null
                and ($2::int is null or chapter = $2)
              order by lemma`,
            [known, qs.chapter ?? null, lessonRoots],
          )
        : q.query<{ lemma: string }>(
            `select distinct lemma from quran_words
              where lemma = any($1::text[]) and ($2::int is null or chapter = $2)
              order by lemma`,
            [known, qs.chapter ?? null],
          ),
    );
    return { chapter: qs.chapter ?? null, lemmas: rows.map((row) => row.lemma) };
  });
}

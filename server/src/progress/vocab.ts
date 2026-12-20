import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { literal, readTogether, type Db, type Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { isValidDate } from './dates.js';
import type { WordState } from './ladder.js';
import { reviewWord } from './wordReview.js';
import { calculateNewWordLimit, type WorkloadConfig } from './workload.js';

/** What the vocabulary routes borrow from the daily portion routes. */
export interface VocabRouteDeps {
  db: Db;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
}

/** The parts of speech that make up the vocabulary: content words, not particles or pronouns. */
export const VOCAB_POS = ['N', 'V', 'ADJ', 'PN'] as const;
/** One row per lemma: its most common gloss, part of speech and first example location. */
export const VOCAB_LEMMAS_SQL = `
  select distinct on (lemma) lemma, pos, gloss, location as example, chapter,
         count(*) over (partition by lemma)::int as occurrences
    from quran_words
   where lemma is not null and gloss is not null and pos = any($1)
   order by lemma, chapter, verse, position`;
const QURAN_WORD_COUNT_SQL = `select count(*)::int as total from quran_words`;
const OPTIONS = 4;

const learnerParams = z.object({ id: z.uuid() });
const localDate = z.string().refine(isValidDate, 'date must be YYYY-MM-DD');
const MODES = ['meaning', 'word', 'audio', 'review'] as const;
export type QuizMode = (typeof MODES)[number];

type Lemma = {
  lemma: string;
  pos: string;
  gloss: string;
  example: string;
  chapter: number;
  occurrences: number;
};
type Progress = { lemma: string; state: WordState; streak: number; due_on: string };

/** Fisher–Yates, in place. */
function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/** A gloss as it is compared for distinctness: brackets gone, lower case, one space. */
const key = (gloss: string) =>
  gloss
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * Vocabulary routes under /learners/:id/vocab: the summary, a quiz, an answer and the word list.
 * Progress is the learner's (RLS); the words are public reference data read as the service.
 */
export async function vocabRoutes(
  app: FastifyInstance,
  deps: VocabRouteDeps,
  random: () => number = Math.random,
) {
  const { db, ownLearner, resolveToday } = deps;

  let lemmaDataPromise: Promise<{ lemmas: Lemma[]; totalOccurrences: number }> | undefined;
  const lemmaData = () =>
    (lemmaDataPromise ??= db
      .asService(async (q) => {
        const [lemmaResult, totalResult] = await Promise.all([
          q.query<Lemma>(VOCAB_LEMMAS_SQL, [VOCAB_POS]),
          q.query<{ total: number }>(QURAN_WORD_COUNT_SQL),
        ]);
        return { lemmas: lemmaResult.rows, totalOccurrences: totalResult.rows[0]?.total ?? 0 };
      })
      .catch((err: unknown) => {
        lemmaDataPromise = undefined; // do not cache a failure; retry on the next request
        throw err;
      }));
  const allLemmas = async () => (await lemmaData()).lemmas;
  const progressOf = async (q: Queryable, id: string) => {
    const { rows } = await q.query<Progress>(
      `select lemma, state, streak, to_char(due_on, 'YYYY-MM-DD') as due_on from word_progress where learner_id = $1`,
      [id],
    );
    return new Map(rows.map((r) => [r.lemma, r]));
  };

  app.get('/learners/:id/vocab/summary', async (req) => {
    const user = currentUser(req);
    const p = parseInput(app, learnerParams, req.params);
    const today = resolveToday(undefined, undefined);
    const { lemmas, totalOccurrences } = await lemmaData();
    const total = lemmas.length;
    return db.asUser(user.id, async (q) => {
      const who = literal(p.id);
      // The ownership check, the counts and the Learner's words in one trip.
      const [own, counts, words] = await readTogether(q, [
        `select 1 from learners where id = ${who}`,
        `select count(*) filter (where state = 'mastered')::int as mastered,
                count(*) filter (where state = 'learning')::int as learning,
                count(*) filter (where due_on <= ${literal(today)}::date)::int as due
           from word_progress where learner_id = ${who}`,
        `select lemma, state, streak, to_char(due_on, 'YYYY-MM-DD') as due_on from word_progress where learner_id = ${who}`,
      ]);
      if (own!.rowCount !== 1) throw app.httpErrors.notFound('Profile not found');
      const { mastered, learning, due } = counts!.rows[0] as {
        mastered: number;
        learning: number;
        due: number;
      };
      const progress = new Map((words!.rows as Progress[]).map((r) => [r.lemma, r]));
      const coverage = lemmas.reduce(
        (totals, lemma) => {
          const state = progress.get(lemma.lemma)?.state;
          if (state === 'mastered') totals.mastered += lemma.occurrences;
          else if (state === 'learning') totals.learning += lemma.occurrences;
          return totals;
        },
        { mastered: 0, learning: 0 },
      );
      return {
        mastered,
        learning,
        remaining: Math.max(total - mastered - learning, 0),
        total,
        due,
        coverage: {
          mastered: totalOccurrences > 0 ? coverage.mastered / totalOccurrences : 0,
          learning: totalOccurrences > 0 ? coverage.learning / totalOccurrences : 0,
        },
      };
    });
  });

  app.get('/learners/:id/vocab/quiz', async (req, reply) => {
    const user = currentUser(req);
    const p = parseInput(app, learnerParams, req.params);
    const qs = parseInput(
      app,
      z.object({
        mode: z.enum(MODES),
        count: z.coerce.number().int().min(1).max(50).default(10),
        chapter: z.coerce.number().int().min(1).max(114).optional(),
        from: z.coerce.number().int().min(1).optional(),
        to: z.coerce.number().int().min(1).optional(),
        date: localDate.optional(),
      }),
      req.query,
    );
    const today = resolveToday(qs.date, undefined);
    const lemmas = await allLemmas();
    // Corpus read first, never inside the user's transaction: a request holding one pool
    // connection while it waits for a second can starve the pool under load.
    const chapterRows =
      qs.mode !== 'review' && qs.chapter
        ? (
            await db.asService(
              async (s) =>
                await s.query<{ lemma: string; location: string }>(
                  `select distinct on (lemma) lemma, location from quran_words
                  where chapter = $1 and verse >= $2 and verse <= $3 and lemma is not null and gloss is not null and pos = any($4)
                  order by lemma, verse, position`,
                  [qs.chapter, qs.from ?? 1, qs.to ?? 9999, VOCAB_POS],
                ),
            )
          ).rows
        : [];
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const progress = await progressOf(q, p.id);
      const stateOf = (l: Lemma) => progress.get(l.lemma)?.state ?? 'new';

      let pool: Lemma[];
      if (qs.mode === 'review') {
        const rank = (l: Lemma) => {
          const pr = progress.get(l.lemma);
          if (!pr) return 2;
          return pr.due_on <= today ? 0 : 1;
        };
        pool = [...lemmas].sort(
          (a, b) =>
            rank(a) - rank(b) ||
            (progress.get(a.lemma)?.due_on ?? '').localeCompare(
              progress.get(b.lemma)?.due_on ?? '',
            ) ||
            a.lemma.localeCompare(b.lemma),
        );
      } else {
        pool = lemmas;
        if (qs.chapter) {
          const inRange = (l: Lemma) => {
            const [c, v] = l.example.split(':').map(Number);
            return c === qs.chapter && (!qs.from || v! >= qs.from) && (!qs.to || v! <= qs.to);
          };
          // The lemma's example may sit elsewhere: look at every token in the range.
          const here = new Map(chapterRows.map((r) => [r.lemma, r.location]));
          pool = lemmas
            .filter((l) => here.has(l.lemma) || inRange(l))
            .map((l) => ({ ...l, example: here.get(l.lemma) ?? l.example }));
        }
        // New words first, then learning, then mastered, each shuffled.
        const order: Record<string, number> = { new: 0, learning: 1, mastered: 2 };
        pool = shuffle([...pool], random).sort((a, b) => order[stateOf(a)]! - order[stateOf(b)]!);
      }

      const byPos = new Map<string, Lemma[]>();
      for (const l of lemmas) byPos.set(l.pos, [...(byPos.get(l.pos) ?? []), l]);
      const questions = [];
      for (const l of pool) {
        if (questions.length === qs.count) break;
        const others = (byPos.get(l.pos) ?? []).filter((o) => o.lemma !== l.lemma);
        const seen = new Set([key(l.gloss)]);
        const distractors: Lemma[] = [];
        for (const o of shuffle([...others], random)) {
          const k = key(o.gloss);
          if (seen.has(k)) continue;
          seen.add(k);
          distractors.push(o);
          if (distractors.length === OPTIONS - 1) break;
        }
        // A word whose kind has too few different glosses cannot be asked; the quiz goes on without it.
        if (distractors.length < OPTIONS - 1) continue;
        const asWord = qs.mode === 'word';
        const text = (x: Lemma) => (asWord ? x.lemma : x.gloss);
        const options = shuffle([l, ...distractors], random).map(text);
        questions.push({
          lemma: l.lemma,
          location: l.example,
          pos: l.pos,
          gloss: l.gloss,
          prompt: asWord ? l.gloss : l.lemma,
          options,
          answer: options.indexOf(text(l)),
          state: stateOf(l),
        });
      }
      if (questions.length === 0) {
        return reply.status(400).send({
          error: { code: 'too_few_words', message: 'Not enough different words here for a quiz' },
        });
      }
      return { questions };
    });
  });

  app.post('/learners/:id/vocab/answer', async (req) => {
    const user = currentUser(req);
    const p = parseInput(app, learnerParams, req.params);
    const b = parseInput(
      app,
      z
        .object({
          lemma: z.string().min(1).max(64),
          correct: z.boolean(),
          date: localDate.optional(),
          request_id: z.uuid().optional(),
        })
        .strict(),
      req.body,
    );
    const today = resolveToday(b.date, undefined);
    const word = (await allLemmas()).find((l) => l.lemma === b.lemma);
    const pathWord = word
      ? null
      : await db.asService((q) =>
          q.query<{ example: string }>(
            `select location as example from quran_words
              where lemma = $1 and gloss is not null
              order by chapter, verse, position limit 1`,
            [b.lemma],
          ),
        );
    const example = word?.example ?? pathWord?.rows[0]?.example;
    if (!example) throw app.httpErrors.notFound('This word is not in the vocabulary');
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const review = await reviewWord({
        queryable: q,
        learnerId: p.id,
        lemma: b.lemma,
        example,
        rating: b.correct ? 'good' : 'again',
        today,
        ...(b.request_id ? { requestId: b.request_id } : {}),
      });
      if (!review) throw app.httpErrors.internalServerError();
      const { item_type: _itemType, key: _key, rating: _rating, ...result } = review;
      return result;
    });
  });

  app.get('/learners/:id/vocab/words/:lemma', async (req) => {
    const user = currentUser(req);
    const p = parseInput(
      app,
      learnerParams.extend({ lemma: z.string().min(1).max(80) }),
      req.params,
    );
    const word = (await allLemmas()).find((l) => l.lemma === p.lemma);
    const pathWord = word
      ? null
      : await db.asService((q) =>
          q.query<{ lemma: string }>(
            `select lemma from quran_words where lemma = $1 and gloss is not null limit 1`,
            [p.lemma],
          ),
        );
    if (!word && !pathWord?.rows[0])
      throw app.httpErrors.notFound('This word is not in the vocabulary');
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const { rows } = await q.query<{
        state: WordState;
        streak: number;
        due_on: string;
        example: string | null;
      }>(
        `select state, streak, to_char(due_on, 'YYYY-MM-DD') as due_on, example
           from word_progress where learner_id = $1 and lemma = $2`,
        [p.id, p.lemma],
      );
      const progress = rows[0];
      return {
        lemma: p.lemma,
        state: progress?.state ?? 'new',
        streak: progress?.streak ?? 0,
        due_on: progress?.due_on ?? null,
        example: progress?.example ?? null,
      };
    });
  });

  app.post('/learners/:id/vocab/words/:lemma/start', async (req) => {
    const user = currentUser(req);
    const p = parseInput(
      app,
      learnerParams.extend({ lemma: z.string().min(1).max(80) }),
      req.params,
    );
    const b = parseInput(
      app,
      z
        .object({
          example: z.string().regex(/^\d{1,3}:\d{1,3}:\d{1,3}$/, 'must look like 2:255:3'),
          date: localDate.optional(),
        })
        .strict(),
      req.body,
    );
    const word = (await allLemmas()).find((l) => l.lemma === p.lemma);
    const pathWord = word
      ? null
      : await db.asService((q) =>
          q.query<{ lemma: string }>(
            `select lemma from quran_words where lemma = $1 and gloss is not null limit 1`,
            [p.lemma],
          ),
        );
    if (!word && !pathWord?.rows[0])
      throw app.httpErrors.notFound('This word is not in the vocabulary');
    // The learner must be the caller's before anything else is looked at.
    await db.asUser(user.id, (q) => ownLearner(q, p.id));
    const validExample = await db.asService(async (q) => {
      const { rows } = await q.query<{ exists: boolean }>(
        'select exists(select 1 from quran_words where lemma = $1 and location = $2) as exists',
        [p.lemma, b.example],
      );
      return rows[0]?.exists === true;
    });
    if (!validExample) throw app.httpErrors.badRequest('The example must contain this word');
    const today = resolveToday(b.date, undefined);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      // Serialize new starts for this learner/day so concurrent requests cannot exceed the cap.
      await q.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [
        `word-start:${p.id}:${today}`,
      ]);
      const { rows: existing } = await q.query<{
        state: WordState;
        streak: number;
        due_on: string;
        example: string | null;
      }>(
        `select state, streak, to_char(due_on, 'YYYY-MM-DD') as due_on, example
           from word_progress where learner_id = $1 and lemma = $2`,
        [p.id, p.lemma],
      );
      if (existing[0]) return { lemma: p.lemma, ...existing[0] };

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
      // The due-review backlog reduces the new-word allowance (spec :329-345).
      const { rows: dueRows } = await q.query<{ n: number }>(
        `select count(*)::int as n from word_progress
          where learner_id = $1 and due_on <= $2::date`,
        [p.id, today],
      );
      const cap = calculateNewWordLimit(dueRows[0]?.n ?? 0, config.newWordsPerDay, config);
      const { rows: countRows } = await q.query<{ started_today: number }>(
        `select count(*)::int as started_today from word_progress
          where learner_id = $1 and started_on = $2::date`,
        [p.id, today],
      );
      if ((countRows[0]?.started_today ?? 0) >= cap) {
        throw Object.assign(
          app.httpErrors.tooManyRequests(
            `Daily limit reached (${cap} new words). Try again tomorrow.`,
          ),
          { errorCode: 'new_word_daily_cap_reached' },
        );
      }
      await q.query(
        `insert into word_progress (learner_id, lemma, state, due_on, streak, example, started_on, updated_at)
         values ($1, $2, 'learning', $3::date, 0, $4, $3::date, now())
         on conflict (learner_id, lemma) do nothing`,
        [p.id, p.lemma, today, b.example],
      );
      const { rows } = await q.query<{
        state: WordState;
        streak: number;
        due_on: string;
        example: string | null;
      }>(
        `select state, streak, to_char(due_on, 'YYYY-MM-DD') as due_on, example
           from word_progress where learner_id = $1 and lemma = $2`,
        [p.id, p.lemma],
      );
      return { lemma: p.lemma, ...rows[0]! };
    });
  });

  app.get('/learners/:id/vocab/words', async (req) => {
    const user = currentUser(req);
    const p = parseInput(app, learnerParams, req.params);
    const qs = parseInput(
      app,
      z.object({
        state: z.enum(['all', 'new', 'learning', 'mastered']).default('all'),
        q: z.string().max(64).optional(),
        pos: z.enum(['all', ...VOCAB_POS]).default('all'),
        sort: z.enum(['frequency', 'alpha']).default('frequency'),
        chapter: z.coerce.number().int().min(1).max(114).optional(),
        cursor: z.string().max(64).optional(),
        limit: z.coerce.number().int().min(1).max(200).default(50),
      }),
      req.query,
    );
    const { lemmas, totalOccurrences } = await lemmaData();
    // Corpus read before the user's transaction, not inside it (one pool connection each).
    const chapterLemmas: Set<string> | null = qs.chapter
      ? new Set(
          (
            await db.asService(async (s) =>
              s.query<{ lemma: string }>(
                `select distinct lemma from quran_words where chapter = $1 and lemma is not null and gloss is not null and pos = any($2)`,
                [qs.chapter, VOCAB_POS],
              ),
            )
          ).rows.map((r) => r.lemma),
        )
      : null;
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const progress = await progressOf(q, p.id);
      const needle = qs.q?.trim().toLowerCase();
      const all = lemmas.filter((l) => {
        const state = progress.get(l.lemma)?.state ?? 'new';
        if (qs.state !== 'all' && state !== qs.state) return false;
        if (qs.pos !== 'all' && l.pos !== qs.pos) return false;
        if (chapterLemmas && !chapterLemmas.has(l.lemma)) return false;
        if (needle && !l.gloss.toLowerCase().includes(needle) && !l.lemma.includes(needle))
          return false;
        return true;
      });
      const byAlpha = (a: Lemma, b: Lemma) => a.lemma.localeCompare(b.lemma);
      const byFrequency = (a: Lemma, b: Lemma) => b.occurrences - a.occurrences || byAlpha(a, b);
      const frequencyRanked = [...all].sort(byFrequency);
      const topShare =
        totalOccurrences > 0
          ? frequencyRanked.slice(0, 100).reduce((sum, lemma) => sum + lemma.occurrences, 0) /
            totalOccurrences
          : 0;
      const sorted = qs.sort === 'alpha' ? [...all].sort(byAlpha) : frequencyRanked;
      const cursorFrequency =
        qs.sort === 'frequency' ? /^(\d+)\|(.*)$/.exec(qs.cursor ?? '') : null;
      const after = !qs.cursor
        ? sorted
        : qs.sort === 'alpha'
          ? sorted.filter((l) => l.lemma.localeCompare(qs.cursor!) > 0)
          : cursorFrequency
            ? sorted.filter(
                (l) =>
                  l.occurrences < Number(cursorFrequency[1]) ||
                  (l.occurrences === Number(cursorFrequency[1]) &&
                    l.lemma.localeCompare(cursorFrequency[2]!) > 0),
              )
            : sorted;
      const page = after.slice(0, qs.limit);
      return {
        total: all.length,
        next:
          after.length > qs.limit
            ? qs.sort === 'alpha'
              ? page[page.length - 1]!.lemma
              : `${page[page.length - 1]!.occurrences}|${page[page.length - 1]!.lemma}`
            : null,
        topShare,
        words: page.map((l) => {
          const pr = progress.get(l.lemma);
          return {
            lemma: l.lemma,
            gloss: l.gloss,
            pos: l.pos,
            state: pr?.state ?? 'new',
            streak: pr?.streak ?? 0,
            due_on: pr?.due_on ?? null,
            example: l.example,
            occurrences: l.occurrences,
          };
        }),
      };
    });
  });
}

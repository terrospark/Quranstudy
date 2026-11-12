import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { isValidDate } from './dates.js';
import { applyWordAnswer, type WordState } from './ladder.js';

/** What the vocabulary routes borrow from the wird routes. */
export interface VocabRouteDeps {
  db: Db;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
}

/** The parts of speech that make up the vocabulary: content words, not particles or pronouns. */
export const VOCAB_POS = ['N', 'V', 'ADJ', 'PN'] as const;
/** One row per lemma: its most common gloss, part of speech and first example location. */
export const VOCAB_LEMMAS_SQL = `
  select distinct on (lemma) lemma, pos, gloss, location as example, chapter
    from quran_words
   where lemma is not null and gloss is not null and pos = any($1)
   order by lemma, chapter, verse, position`;
const OPTIONS = 4;

const learnerParams = z.object({ id: z.uuid() });
const localDate = z.string().refine(isValidDate, 'date must be YYYY-MM-DD');
const MODES = ['meaning', 'word', 'audio', 'review'] as const;
export type QuizMode = (typeof MODES)[number];

type Lemma = { lemma: string; pos: string; gloss: string; example: string; chapter: number };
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

  const allLemmas = () =>
    db.asService(async (q) => (await q.query<Lemma>(VOCAB_LEMMAS_SQL, [VOCAB_POS])).rows);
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
    const total = (await allLemmas()).length;
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const { rows } = await q.query<{ mastered: number; learning: number; due: number }>(
        `select count(*) filter (where state = 'mastered')::int as mastered,
                count(*) filter (where state = 'learning')::int as learning,
                count(*) filter (where due_on <= $2::date)::int as due
           from word_progress where learner_id = $1`,
        [p.id, today],
      );
      const { mastered, learning, due } = rows[0]!;
      return {
        mastered,
        learning,
        remaining: Math.max(total - mastered - learning, 0),
        total,
        due,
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
          const { rows } = await db.asService(
            async (s) =>
              await s.query<{ lemma: string; location: string }>(
                `select distinct on (lemma) lemma, location from quran_words
                  where chapter = $1 and verse >= $2 and verse <= $3 and lemma is not null and gloss is not null and pos = any($4)
                  order by lemma, verse, position`,
                [qs.chapter, qs.from ?? 1, qs.to ?? 9999, VOCAB_POS],
              ),
          );
          const here = new Map(rows.map((r) => [r.lemma, r.location]));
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
        })
        .strict(),
      req.body,
    );
    const today = resolveToday(b.date, undefined);
    const word = (await allLemmas()).find((l) => l.lemma === b.lemma);
    if (!word) throw app.httpErrors.notFound('This word is not in the vocabulary');
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const { rows } = await q.query<{ streak: number }>(
        'select streak from word_progress where learner_id = $1 and lemma = $2',
        [p.id, b.lemma],
      );
      const s = applyWordAnswer(rows[0] ?? null, b.correct, today);
      await q.query(
        `insert into word_progress (learner_id, lemma, state, due_on, streak, example, updated_at)
         values ($1, $2, $3, $4, $5, $6, now())
         on conflict (learner_id, lemma) do update
           set state = $3, due_on = $4, streak = $5, updated_at = now()`,
        [p.id, b.lemma, s.state, s.due_on, s.streak, word.example],
      );
      return { lemma: b.lemma, ...s };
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
        chapter: z.coerce.number().int().min(1).max(114).optional(),
        cursor: z.string().max(64).optional(),
        limit: z.coerce.number().int().min(1).max(200).default(50),
      }),
      req.query,
    );
    const lemmas = await allLemmas();
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const progress = await progressOf(q, p.id);
      const needle = qs.q?.trim().toLowerCase();
      let chapterLemmas: Set<string> | null = null;
      if (qs.chapter) {
        const { rows } = await db.asService(async (s) =>
          s.query<{ lemma: string }>(
            `select distinct lemma from quran_words where chapter = $1 and lemma is not null and gloss is not null and pos = any($2)`,
            [qs.chapter, VOCAB_POS],
          ),
        );
        chapterLemmas = new Set(rows.map((r) => r.lemma));
      }
      const all = lemmas
        .filter((l) => {
          const state = progress.get(l.lemma)?.state ?? 'new';
          if (qs.state !== 'all' && state !== qs.state) return false;
          if (chapterLemmas && !chapterLemmas.has(l.lemma)) return false;
          if (needle && !l.gloss.toLowerCase().includes(needle) && !l.lemma.includes(needle))
            return false;
          return true;
        })
        .sort((a, b) => a.lemma.localeCompare(b.lemma));
      const after = qs.cursor ? all.filter((l) => l.lemma.localeCompare(qs.cursor!) > 0) : all;
      const page = after.slice(0, qs.limit);
      return {
        total: all.length,
        next: after.length > qs.limit ? page[page.length - 1]!.lemma : null,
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
          };
        }),
      };
    });
  });
}

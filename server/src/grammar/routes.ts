import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { isValidDate } from '../progress/dates.js';
import {
  gradeGrammarAnswer,
  isLearnerVisible,
  type GrammarBank,
  type GrammarItem,
} from './bank.js';
import { reviewGrammarItem } from './grammarReview.js';
import { buildPlaygroundQuestions, type PlaygroundWordRow } from './playground.js';

export type GrammarCatalog = {
  get(): Promise<{ bank: GrammarBank; byId: Map<string, GrammarItem> }>;
};

/**
 * The hand-authored bank plus the items generated from the corpus. Generated items come after
 * the hand ones; a generated id that clashes with a hand-authored id is dropped.
 */
export function createGrammarCatalog(
  bank: GrammarBank,
  corpus: { get(): Promise<GrammarItem[]> },
): GrammarCatalog {
  let last: { generated: GrammarItem[]; value: Awaited<ReturnType<GrammarCatalog['get']>> } | null =
    null;
  return {
    async get() {
      const generated = await corpus.get();
      if (last?.generated === generated) return last.value;
      const byId = new Map<string, GrammarItem>(bank.items.map((i) => [i.id, i]));
      for (const item of generated) if (!byId.has(item.id)) byId.set(item.id, item);
      const value = { bank: { ...bank, items: [...byId.values()] }, byId };
      last = { generated, value };
      return value;
    },
  };
}

/**
 * Public: topics, Rule Cards and the items a Learner may be shown (see isLearnerVisible). No
 * account needed. Hidden items are neither served, due in Review, nor reviewable.
 */
export async function grammarPublicRoutes(
  app: FastifyInstance,
  catalog: GrammarCatalog,
  corpusDb?: Db,
) {
  app.get('/grammar', async (_req, reply) => {
    void reply.header('cache-control', 'public, max-age=3600');
    const { bank } = await catalog.get();
    return {
      version: bank.version,
      topics: bank.topics,
      items: bank.items.filter(isLearnerVisible),
    };
  });

  app.get('/grammar/playground', async (req, reply) => {
    if (!corpusDb) {
      return reply.status(503).send({
        error: { code: 'roots_unavailable', message: 'Corpus morphology is not configured' },
      });
    }
    const { chapter, verse } = parseInput(
      app,
      z.object({
        chapter: z.coerce.number().int().min(1).max(114),
        verse: z.coerce.number().int().min(1).max(286),
      }),
      req.query,
    );
    const rows = await corpusDb.asService((q) =>
      q.query<PlaygroundWordRow>(
        `select location, coalesce(lemma, gloss, pos) as arabic, root, lemma, gloss, segments
       from quran_words
       where chapter = $1 and verse = $2
       order by position asc`,
        [chapter, verse],
      ),
    );
    return {
      chapter,
      verse,
      questions: buildPlaygroundQuestions(rows.rows, chapter, verse),
    };
  });
}

export interface GrammarLearnerRouteDeps {
  db: Db;
  catalog: GrammarCatalog;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
  timezone(q: Queryable, id: string): Promise<string | null | undefined>;
}

const learnerParams = z.object({ id: z.uuid() });

const reviewBody = z
  .object({
    correct_first_try: z.boolean(),
    used_hint: z.boolean(),
    request_id: z.uuid(),
    date: z.string().refine(isValidDate, 'date must be YYYY-MM-DD').optional(),
  })
  .strict();

export async function grammarLearnerRoutes(app: FastifyInstance, deps: GrammarLearnerRouteDeps) {
  const { db, catalog } = deps;

  app.get('/learners/:id/grammar/progress', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const { bank, byId } = await catalog.get();
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const { rows } = await q.query<{
        item_id: string;
        state: 'learning' | 'mastered';
        due_on: string;
      }>(
        `select item_id, state, to_char(due_on, 'YYYY-MM-DD') as due_on
           from grammar_progress where learner_id = $1 order by item_id`,
        [id],
      );
      // Cards for items that left the catalog, or are no longer shown to Learners, are ignored.
      const cards = rows.filter((r) => {
        const item = byId.get(r.item_id);
        return item !== undefined && isLearnerVisible(item);
      });
      const total = new Map<string, number>();
      for (const item of bank.items.filter(isLearnerVisible)) {
        total.set(item.topic, (total.get(item.topic) ?? 0) + 1);
      }
      const learning = new Map<string, number>();
      const mastered = new Map<string, number>();
      for (const c of cards) {
        const topic = byId.get(c.item_id)!.topic;
        const counts = c.state === 'mastered' ? mastered : learning;
        counts.set(topic, (counts.get(topic) ?? 0) + 1);
      }
      return {
        topics: bank.topics.map((t) => {
          const l = learning.get(t.id) ?? 0;
          const m = mastered.get(t.id) ?? 0;
          return { topic: t.id, new: (total.get(t.id) ?? 0) - l - m, learning: l, mastered: m };
        }),
        items: cards.map((c) => ({ item_id: c.item_id, state: c.state, due_on: c.due_on })),
      };
    });
  });

  app.post('/learners/:id/grammar/items/:itemId/review', async (req) => {
    const user = currentUser(req);
    const p = parseInput(
      app,
      learnerParams.extend({ itemId: z.string().min(1).max(80) }),
      req.params,
    );
    const b = parseInput(app, reviewBody, req.body);
    const item = (await catalog.get()).byId.get(p.itemId);
    // A hidden item cannot be answered on any screen, so it cannot start or move a card.
    if (!item || !isLearnerVisible(item)) throw app.httpErrors.notFound('Unknown grammar item');
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, p.id);
      const today = deps.resolveToday(b.date, (await deps.timezone(q, p.id)) ?? undefined);
      return reviewGrammarItem({
        queryable: q,
        learnerId: p.id,
        itemId: item.id,
        topic: item.topic,
        rating: gradeGrammarAnswer({ correctFirstTry: b.correct_first_try, usedHint: b.used_hint }),
        today,
        requestId: b.request_id,
      });
    });
  });
}

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { previewWordIntervals, type StoredWordCard } from './fsrs.js';
import type { GrammarCatalog } from '../grammar/routes.js';
import { compressDueQueue } from '../teacher/compression.js';
import { dueQueueCap } from './workload.js';

/**
 * QHVLE Phase 3 — unified review queue (spec :1099-1101, planner design :107-111).
 * Merges due word cards (word_progress), due vocabulary records
 * (user_vocab_records) and due Grammar Items (grammar_progress) into one oldest-due-first queue with a stable tie-break.
 * No interval is recomputed here; the stored FSRS state is simply surfaced.
 * Grammar Items are returned only when the request has `include=grammar_item`.
 */
export interface ReviewRouteDeps {
  db: Db;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
  timezone(q: Queryable, id: string): Promise<string | null | undefined>;
  /** Grammar cards for items no longer in the catalog are left out of the queue. */
  grammar: GrammarCatalog;
}

type DueRow = {
  lemma: string;
  example: string | null;
  due_on: string;
  topic: string | null;
  source: 'word_progress' | 'user_vocab_records' | 'grammar_progress';
  stability: number | null;
  difficulty: number | null;
  fsrs_state: number | null;
  scheduled_days: number | null;
  reps: number;
  lapses: number;
  last_reviewed_at: string | null;
  last_reviewed_on: string | null;
};

function asCard(r: DueRow): StoredWordCard {
  return {
    stability: r.stability === null ? null : Number(r.stability),
    difficulty: r.difficulty === null ? null : Number(r.difficulty),
    fsrs_state: r.fsrs_state,
    scheduled_days: r.scheduled_days,
    reps: r.reps,
    lapses: r.lapses,
    last_reviewed_at: r.last_reviewed_at,
    last_reviewed_on: r.last_reviewed_on,
    due_on: r.due_on,
  };
}

function itemType(source: DueRow['source']) {
  if (source === 'word_progress') return 'word';
  if (source === 'grammar_progress') return 'grammar_item';
  return 'vocab_record';
}

export async function reviewRoutes(app: FastifyInstance, deps: ReviewRouteDeps) {
  const { db } = deps;
  const learnerParams = z.object({ id: z.uuid() });

  app.get('/learners/:id/reviews/due', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const qs = parseInput(
      app,
      z.object({
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        limit: z.coerce.number().int().min(1).max(100).default(50),
        // Comma-separated opt-ins, e.g. `include=grammar_item`. Unknown values are ignored.
        include: z.string().max(200).optional(),
      }),
      req.query,
    );
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const tz = await deps.timezone(q, id);
      const today = deps.resolveToday(qs.date, tz ?? undefined);
      // The visible queue is capped by the configurable daily review maximum (:317, :345).
      const cap = dueQueueCap(qs.limit);
      // Grammar rows are opt-in so older clients, which cannot render them, never see them or
      // spend cap on them. Without the opt-in the catalog is not consulted at all.
      const includes = new Set((qs.include ?? '').split(',').map((v) => v.trim()));
      let grammarIds: string[] = [];
      if (includes.has('grammar_item')) {
        // Grammar must never take the Review queue down: on failure, word/vocab rows still return.
        try {
          grammarIds = [...(await deps.grammar.get()).byId.keys()];
        } catch (err) {
          app.log.warn({ err }, 'grammar catalog unavailable for review queue');
        }
      }
      const { rows } = await q.query<DueRow>(
        `select lemma, example, topic, to_char(due_on, 'YYYY-MM-DD') as due_on, source,
                stability, difficulty, fsrs_state, scheduled_days, reps, lapses,
                last_reviewed_at, to_char(last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on
           from (
             select lemma, example, null::text as topic, due_on, 'word_progress' as source,
                    stability, difficulty, fsrs_state, scheduled_days, reps, lapses,
                    last_reviewed_at, last_reviewed_on
               from word_progress wp
              where wp.learner_id = $1
                and wp.due_on <= $2::date
                and not exists (
                  select 1 from user_vocab_records u
                   where u.learner_id = wp.learner_id and u.lemma = wp.lemma
                )
             union all
             select lemma, example, null::text as topic, next_review_at as due_on,
                    'user_vocab_records' as source,
                    stability, difficulty, fsrs_state, scheduled_days, reps, lapses,
                    last_reviewed_at, last_reviewed_on
               from user_vocab_records
              where learner_id = $1 and next_review_at is not null and next_review_at <= $2::date
             union all
             select item_id as lemma, null as example, topic, due_on,
                    'grammar_progress' as source,
                    stability, difficulty, fsrs_state, scheduled_days, reps, lapses,
                    last_reviewed_at, last_reviewed_on
               from grammar_progress
              where learner_id = $1 and due_on <= $2::date and item_id = any($4::text[])
           ) all_due
          order by due_on asc, source asc, lemma asc
          limit $3`,
        [id, today, cap, grammarIds],
      );
      const formattedDue = rows.map((row) => ({
        item_type: itemType(row.source),
        key: row.lemma,
        lemma: row.source === 'grammar_progress' ? null : row.lemma,
        example: row.example,
        topic: row.topic,
        due_on: row.due_on,
        stability: row.stability === null ? null : Number(row.stability),
        difficulty: row.difficulty === null ? null : Number(row.difficulty),
        nextIntervals: previewWordIntervals(asCard(row), today),
      }));

      if (includes.has('compressed_ayah') && formattedDue.length >= 3) {
        const dueLemmas = formattedDue.map((d) => d.lemma).filter((l): l is string => Boolean(l));
        if (dueLemmas.length >= 3) {
          try {
            const [ayahRes, knownRes] = await Promise.all([
              q.query<{ chapter: number; verse: number; lemmas: string[] }>(
                `select chapter, verse, array_agg(lemma) filter (where lemma is not null) as lemmas
                   from quran_words
                  where (chapter, verse) in (
                    select distinct chapter, verse from quran_words where lemma = any($1::text[])
                  )
                  group by chapter, verse
                 having count(distinct lemma) filter (where lemma = any($1::text[])) >= 3
                  order by chapter, verse
                  limit 25`,
                [dueLemmas],
              ),
              q.query<{ lemma: string }>(
                `select lemma from user_vocab_records
                  where learner_id = $1
                    and learning_state in ('learning', 'developing', 'established', 'mastered')`,
                [id],
              ),
            ]);
            const { compressed, remaining } = compressDueQueue({
              dueItems: formattedDue,
              ayahCandidates: ayahRes.rows.map((r) => ({
                verseKey: `${r.chapter}:${r.verse}`,
                chapter: r.chapter,
                verse: r.verse,
                lemmas: r.lemmas ?? [],
              })),
              knownLemmas: new Set(knownRes.rows.map((r) => r.lemma)),
            });
            return {
              date: today,
              limit: cap,
              due: [...compressed, ...remaining].slice(0, cap),
            };
          } catch (err) {
            app.log.warn({ err }, 'compressed_ayah lookup failed; returning flat review queue');
          }
        }
      }

      return {
        date: today,
        limit: cap,
        due: formattedDue,
      };
    });
  });
}

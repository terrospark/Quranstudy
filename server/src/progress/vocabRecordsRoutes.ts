import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { previewWordIntervals, currentSchedulerVersion, type StoredWordCard } from './fsrs.js';
import { applyReview } from './reviewScheduling.js';
import { withReplay } from './replay.js';
import { currentUser, parseInput } from '../http.js';
import {
  applyExposure,
  availableExercises,
  introduce,
  EMPTY_DIMENSIONS,
  type DimensionScores,
  type ExerciseType,
  type LearningStage,
} from './learningStages.js';

/**
 * QHVLE Phase 2 — learner vocabulary records & exercise events.
 *
 * Everything here is data-independent: records are keyed to a lemma STRING supplied
 * by the caller, and no Arabic form, gloss, morphology, occurrence count or frequency
 * is created or asserted. Canonical/verified lemma data is a STUB (503) until a future
 * validated import fills `quran_lemmas` (spec :197-198, :1248-1249, :1409, :1425).
 * Frequency reads come from the derived `vocab_lemma_frequency` view over the existing
 * verified `quran_words` occurrence table and are flagged `derived_unverified`.
 */

export interface VocabRecordsRouteDeps {
  db: Db;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
}

const learnerParams = z.object({ id: z.uuid() });
const lemmaParam = z.object({ id: z.uuid(), lemma: z.string().min(1).max(100) });
const location = z.string().regex(/^(\d{1,3}:\d{1,3}:\d{1,3})$/);
const EXERCISES: ExerciseType[] = [
  'arabic_to_meaning',
  'meaning_to_arabic',
  'listen_identify',
  'word_in_ayah',
  'fill_meaning',
  'root_identification',
];

type RecordRow = {
  lemma: string;
  learning_state: LearningStage;
  example: string | null;
  recognition_score: number;
  meaning_score: number;
  context_score: number;
  retention_score: number;
  total_reviews: number;
  correct_reviews: number;
  stability: number | null;
  difficulty: number | null;
  fsrs_state: number | null;
  scheduled_days: number | null;
  reps: number;
  lapses: number;
  last_reviewed_at: string | null;
  last_reviewed_on: string | null;
  next_review_at: string | null;
};

function dimensions(r: RecordRow): DimensionScores {
  return {
    recognition: Number(r.recognition_score),
    meaning: Number(r.meaning_score),
    context: Number(r.context_score),
    retention: Number(r.retention_score),
  };
}

/** Map a stored record row to the FSRS scheduler's card shape. */
function storedCard(r: RecordRow): StoredWordCard {
  return {
    stability: r.stability === null ? null : Number(r.stability),
    difficulty: r.difficulty === null ? null : Number(r.difficulty),
    fsrs_state: r.fsrs_state,
    scheduled_days: r.scheduled_days,
    reps: r.reps,
    lapses: r.lapses,
    last_reviewed_at: r.last_reviewed_at,
    last_reviewed_on: r.last_reviewed_on,
    due_on: r.next_review_at,
  };
}

export async function vocabRecordsRoutes(app: FastifyInstance, deps: VocabRecordsRouteDeps) {
  const { db } = deps;

  async function loadRecord(
    q: Queryable,
    learnerId: string,
    lemma: string,
    lock = false,
  ): Promise<RecordRow | null> {
    const { rows } = await q.query<RecordRow>(
      `select lemma, learning_state, example, recognition_score, meaning_score,
              context_score, retention_score, total_reviews, correct_reviews,
              stability, difficulty, fsrs_state, scheduled_days, reps, lapses,
              last_reviewed_at, to_char(last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on,
              to_char(next_review_at, 'YYYY-MM-DD') as next_review_at
         from user_vocab_records where learner_id = $1 and lemma = $2${lock ? ' for update' : ''}`,
      [learnerId, lemma],
    );
    return rows[0] ?? null;
  }

  // GET /learners/:id/vocab/records — learner's records, frequency derived from verified occurrences.
  app.get('/learners/:id/vocab/records', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const query = parseInput(
      app,
      z.object({
        state: z.string().optional(),
        limit: z.coerce.number().int().min(1).max(200).default(50),
      }),
      req.query,
    );
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const params: unknown[] = [id];
      const filter = query.state ? ' and r.learning_state = $2' : '';
      if (query.state) params.push(query.state);
      params.push(query.limit);
      const { rows } = await q.query(
        `select r.lemma, r.learning_state, r.example, r.total_reviews, r.correct_reviews,
                coalesce(f.occurrences, 0)::int as occurrences,
                coalesce(f.surah_count, 0)::int as surah_count,
                coalesce(f.example, r.example) as example_location
           from user_vocab_records r
           left join vocab_lemma_frequency f on f.lemma = r.lemma
          where r.learner_id = $1${filter}
          order by coalesce(f.occurrences, 0) desc, r.lemma asc
          limit $${params.length}`,
        params,
      );
      return {
        records: rows,
        frequency_source: 'derived_unverified' as const,
        data_status: 'unverified' as const,
      };
    });
  });

  // GET /learners/:id/vocab/records/:lemma — one record with its dimension scores.
  app.get('/learners/:id/vocab/records/:lemma', async (req) => {
    const user = currentUser(req);
    const { id, lemma } = parseInput(app, lemmaParam, req.params);
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const record = await loadRecord(q, id, lemma);
      if (!record) throw app.httpErrors.notFound('Vocabulary record not found');
      return { ...record, dimensions: dimensions(record), data_status: 'unverified' as const };
    });
  });

  // POST /learners/:id/vocab/records — introduce a lemma (unseen → introduced).
  app.post('/learners/:id/vocab/records', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({ lemma: z.string().min(1).max(100), example: location.optional() }).strict(),
      req.body,
    );
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const existing = await loadRecord(q, id, body.lemma);
      const stage: LearningStage = introduce(existing?.learning_state ?? 'unseen');
      await q.query(
        `insert into user_vocab_records
           (learner_id, lemma, learning_state, example, introduced_at)
         values ($1, $2, $3, $4, case when $3 = 'introduced' then now() else null end)
         on conflict (learner_id, lemma) do update set
           learning_state = excluded.learning_state,
           example = coalesce(excluded.example, user_vocab_records.example)`,
        [id, body.lemma, stage, body.example ?? null],
      );
      return {
        lemma: body.lemma,
        learning_state: stage,
        replayed: false,
        data_status: 'unverified' as const,
      };
    });
  });

  // POST /learners/:id/vocab/records/:lemma/exercise — record one of the 6 exercise types.
  app.post('/learners/:id/vocab/records/:lemma/exercise', async (req) => {
    const user = currentUser(req);
    const { id, lemma } = parseInput(app, lemmaParam, req.params);
    const body = parseInput(
      app,
      z
        .object({
          request_id: z.uuid(),
          exercise_type: z.enum(EXERCISES as [ExerciseType, ...ExerciseType[]]),
          correct: z.boolean(),
          rating: z.enum(['again', 'hard', 'good', 'easy']).default('good'),
          response_time_ms: z.number().int().min(0).optional(),
        })
        .strict(),
      req.body,
    );
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      await q.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [
        `vocab-record:${id}:${lemma}`,
      ]);
      const replay = await q.query(
        `select learning_state from vocab_exercise_events e
           join user_vocab_records r on r.learner_id = e.learner_id and r.lemma = e.lemma
          where e.learner_id = $1 and e.request_id = $2`,
        [id, body.request_id],
      );
      const current = await loadRecord(q, id, lemma, true);
      if (!current) throw app.httpErrors.notFound('Introduce the lemma first');
      // Spec :253-254 — only the exercises unlocked for the current stage may be used.
      if (
        !availableExercises(current.learning_state, current.correct_reviews).includes(
          body.exercise_type,
        )
      ) {
        throw app.httpErrors.badRequest('This exercise is locked at the current learning stage');
      }

      // The backend computes the next review date with FSRS — never the client (:904-905).
      const outcome = applyReview({
        rating: body.rating,
        exercise: body.exercise_type,
        previous: storedCard(current),
        dimensions: dimensions(current),
        stage: current.learning_state,
        correctReviews: current.correct_reviews,
        today: deps.resolveToday(undefined, undefined),
      });
      const nextDims = outcome.dimensions;
      const nextStage = outcome.stage;

      if (replay.rows[0]) {
        return {
          lemma,
          learning_state: replay.rows[0].learning_state,
          replayed: true,
          data_status: 'unverified' as const,
        };
      }

      try {
        await q.query(
          `insert into vocab_exercise_events
             (learner_id, request_id, lemma, exercise_type, response_rating, is_correct, response_time_ms)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [
            id,
            body.request_id,
            lemma,
            body.exercise_type,
            body.rating ?? null,
            body.correct,
            body.response_time_ms ?? null,
          ],
        );
      } catch (e) {
        // Unique race: another request with this id committed first — replay its result.
        const again = await q.query(
          'select 1 from vocab_exercise_events where learner_id = $1 and request_id = $2 and lemma = $3',
          [id, body.request_id, lemma],
        );
        if (again.rowCount === 1) {
          return {
            lemma,
            learning_state: current.learning_state,
            replayed: true,
            data_status: 'unverified' as const,
          };
        }
        throw e;
      }

      const today = deps.resolveToday(undefined, undefined);
      await q.query(
        `update user_vocab_records set
           learning_state = $3, recognition_score = $4, meaning_score = $5,
           context_score = $6, retention_score = $7, total_reviews = total_reviews + 1,
           correct_reviews = correct_reviews + $8, last_reviewed_at = now(),
           last_reviewed_on = $9::date,
           stability = $10, difficulty = $11, fsrs_state = $12, scheduled_days = $13,
           reps = $14, lapses = $15, last_rating = $16,
           scheduler_version = $17, next_review_at = $18::date
         where learner_id = $1 and lemma = $2`,
        [
          id,
          lemma,
          nextStage,
          nextDims.recognition,
          nextDims.meaning,
          nextDims.context,
          nextDims.retention,
          body.correct ? 1 : 0,
          today,
          outcome.schedule.stability,
          outcome.schedule.difficulty,
          outcome.schedule.fsrs_state,
          outcome.schedule.scheduled_days,
          outcome.schedule.reps,
          outcome.schedule.lapses,
          outcome.schedule.last_rating,
          currentSchedulerVersion(),
          outcome.schedule.due_on,
        ],
      );
      return {
        lemma,
        learning_state: nextStage,
        replayed: false,
        data_status: 'unverified' as const,
        due_on: outcome.schedule.due_on,
        nextIntervals: previewWordIntervals(storedCard(current), today),
        stability: outcome.schedule.stability,
        difficulty: outcome.schedule.difficulty,
        fsrs_state: outcome.schedule.fsrs_state,
      };
    });
  });

  // POST /learners/:id/vocab/records/:lemma/exposure — contextual encounter (exposure ≠ recall).
  app.post('/learners/:id/vocab/records/:lemma/exposure', async (req) => {
    const user = currentUser(req);
    const { id, lemma } = parseInput(app, lemmaParam, req.params);
    const body = parseInput(
      app,
      z
        .object({
          location: location.optional(),
          revealed: z.boolean().default(false),
          independently_recalled: z.boolean().default(false),
          request_id: z.uuid().optional(),
        })
        .strict(),
      req.body,
    );
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      // A buffered replay must not increment exposure_count twice.
      const { value } = await withReplay({
        q,
        learnerId: id,
        requestId: body.request_id,
        endpoint: 'vocab-exposure',
        mutate: async () => {
          const { rows } = await q.query<{
            context_understanding: 'unseen' | 'exposed' | 'recognised' | 'recalled';
          }>(
            `select context_understanding from contextual_assessments
              where learner_id = $1 and lemma = $2 and location is not distinct from $3`,
            [id, lemma, body.location ?? null],
          );
          const next = applyExposure(rows[0]?.context_understanding ?? 'unseen', {
            revealed: body.revealed,
            independentlyRecalled: body.independently_recalled,
          });
          await q.query(
            `insert into contextual_assessments
               (learner_id, lemma, location, exposure_count, revealed, independently_recalled, context_understanding)
             values ($1, $2, $3, 1, $4, $5, $6)
             on conflict (learner_id, lemma, location) do update set
               exposure_count = contextual_assessments.exposure_count + 1,
               revealed = excluded.revealed or contextual_assessments.revealed,
               independently_recalled = excluded.independently_recalled or contextual_assessments.independently_recalled,
               context_understanding = excluded.context_understanding,
               updated_at = now()`,
            [id, lemma, body.location ?? null, body.revealed, body.independently_recalled, next],
          );
          // An exposure never changes the learning stage or any dimension.
          return {
            lemma,
            context_understanding: next,
            learning_state_unchanged: true,
            data_status: 'unverified' as const,
          };
        },
      });
      return value;
    });
  });

  // GET /learners/:id/vocab/records/:lemma/verified — canonical data STUB until import exists.
  app.get('/learners/:id/vocab/records/:lemma/verified', async (req) => {
    const user = currentUser(req);
    const { id, lemma } = parseInput(app, lemmaParam, req.params);
    await db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
    });
    // quran_lemmas is service-only reference data — read it as the service role
    // (RLS default-deny for clients). Until a validated import marks a row verified,
    // canonical data is explicitly unavailable (spec :1409 — identify missing data).
    const rows = await db.asService(async (q) => {
      const result = await q.query(
        `select arabic_text, normalized_text, root, primary_meaning, part_of_speech,
                occurrence_count, surah_count, frequency_rank, dataset_source, dataset_version
           from quran_lemmas where lemma = $1 and verification_status = 'verified'`,
        [lemma],
      );
      return result.rows;
    });
    if (!rows[0]) {
      throw app.httpErrors.serviceUnavailable(
        'Verified vocabulary data is not available for this lemma',
      );
    }
    return { ...rows[0], data_status: 'verified' as const };
  });

  // Keep the imported constants referenced so they are not silently dropped if a
  // future phase wires exercise scheduling from the route layer.
  void EMPTY_DIMENSIONS;
  void EXERCISES;
}

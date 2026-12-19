/**
 * QHVLE Phase 4 — personalised daily plan API (spec algo.txt:369-449, :855-858).
 *
 * Assembles the eight input families on the server, calls the pure coordinator, and
 * stores the result with one-plan-per-local-day idempotency. No Quranic text is produced
 * here: activity references are verse keys / lemmas only (:804-805).
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { addDays, isValidDate, localToday } from './dates.js';
import { withReplay } from './replay.js';
import { getActiveAlgorithmConfig } from './algorithmConfigStore.js';
import {
  loadGoal,
  loadHabitDays,
  lastQualifyingDateAllTime,
  type GoalSettings,
} from './habitRoutes.js';
import { generateDailyPlan, type DailyPlan } from './dailyPlan.js';
import type { WordCandidate } from './learningStages.js';
import { selectContextualAyahs, type VerifiedAyahOccurrence } from './contextualAyahs.js';

export interface PlanRouteDeps {
  db: Db;
  now: () => Date;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
  timezone(q: Queryable, id: string): Promise<string | undefined>;
}

const learnerParams = z.object({ id: z.uuid() });
const localDate = z.string().refine(isValidDate, 'date must be YYYY-MM-DD');
const activityParams = z.object({ id: z.uuid(), activityId: z.uuid() });

/**
 * The plan day is the learner's stored-timezone day (spec :796). The client-supplied
 * date is advisory only: when it disagrees with the stored timezone we use the latter,
 * so a device in a different zone can't silently create a plan for the wrong reading day.
 */
async function planDate(deps: PlanRouteDeps, q: Queryable, learnerId: string, clientDate?: string) {
  const tz = await deps.timezone(q, learnerId);
  const authoritative = localToday(tz ?? 'Africa/Lagos', deps.now());
  if (clientDate) deps.resolveToday(clientDate, tz ?? undefined); // keeps the ±2-day validation
  return authoritative;
}

type PlanRow = {
  id: string;
  learner_id: string;
  plan_date: string;
  reading_target: DailyPlan['readingGoal'];
  vocabulary_target: number;
  review_target: number;
  context_target: number;
  estimated_duration_minutes: number | null;
  algorithm_version: string | null;
  plan_status: string;
  created_at: string;
  updated_at: string;
};

type ActivityRow = {
  id: string;
  activity_type: string;
  reference_id: string | null;
  activity_order: number;
  status: string;
  completed_at: string | null;
};

function response(plan: PlanRow, activities: ActivityRow[]) {
  return {
    plan: {
      id: plan.id,
      date: plan.plan_date,
      reading: plan.reading_target,
      vocabulary: {
        due_reviews: plan.review_target,
        new_words: plan.vocabulary_target,
        context_exercises: plan.context_target,
      },
      estimated_duration_minutes: plan.estimated_duration_minutes,
      algorithm_version: plan.algorithm_version,
      status: plan.plan_status,
      activities: activities.map((a) => ({
        id: a.id,
        type: a.activity_type,
        reference_id: a.reference_id,
        activity_order: a.activity_order,
        status: a.status,
        completed_at: a.completed_at,
      })),
    },
  };
}

async function loadPlan(q: Queryable, learnerId: string, date: string) {
  const { rows: planRows } = await q.query<PlanRow>(
    `select id::text, learner_id::text, plan_date::text, reading_target,
            vocabulary_target, review_target, context_target,
            estimated_duration_minutes, algorithm_version, plan_status,
            created_at::text, updated_at::text
       from daily_learning_plans where learner_id = $1 and plan_date = $2::date`,
    [learnerId, date],
  );
  const plan = planRows[0];
  if (!plan) return null;
  const { rows: activities } = await q.query<ActivityRow>(
    `select id::text, activity_type, reference_id, activity_order, status, completed_at::text
       from plan_activities where plan_id = $1 order by activity_order`,
    [plan.id],
  );
  return { plan, activities };
}

/**
 * Every lemma token in the corpus (the contextual-reinforcement candidates are all lemmas of
 * vocab_lemma_frequency, which is every lemma in quran_words). Corpus data changes only on a
 * re-import, so it is kept for an hour per database.
 */
const CORPUS_TTL_MS = 60 * 60 * 1000;
const corpusCache = new WeakMap<Db, { at: number; rows: Promise<VerifiedAyahOccurrence[]> }>();
function corpusOccurrences(db: Db): Promise<VerifiedAyahOccurrence[]> {
  const hit = corpusCache.get(db);
  if (hit && Date.now() - hit.at < CORPUS_TTL_MS) return hit.rows;
  const rows = db
    .asService(async (sq) => {
      const { rows } = await sq.query<{
        chapter: number;
        verse: number;
        lemma: string;
        position: number;
      }>(`select chapter, verse, lemma, position from quran_words where lemma is not null`);
      return rows.map((r) => ({
        verseKey: `${r.chapter}:${r.verse}`,
        lemma: r.lemma,
        position: r.position,
      }));
    })
    .catch((err: unknown) => {
      corpusCache.delete(db);
      throw err;
    });
  corpusCache.set(db, { at: Date.now(), rows });
  return rows;
}

async function generate(
  deps: PlanRouteDeps,
  userId: string,
  learnerId: string,
  date: string,
  force: boolean,
): Promise<{ plan: PlanRow; activities: ActivityRow[] }> {
  const cfg = getActiveAlgorithmConfig();
  // quran_words is service-read only. Read it BEFORE opening the user's transaction: a request
  // that holds one pool connection while it waits for a second can starve the pool under load.
  const corpus = cfg.personalisation.contextual_reinforcement
    ? await corpusOccurrences(deps.db)
    : [];
  return deps.db.asUser(userId, async (q) => {
    // Serialise generation for this learner/day INSIDE the write transaction so the
    // advisory lock is held until commit (spec :1392 — transactions + idempotency).
    await q.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [
      `plan:${learnerId}:${date}`,
    ]);
    await deps.ownLearner(q, learnerId);
    const existing = await loadPlan(q, learnerId, date);
    if (existing && !force) return existing;

    const goal: GoalSettings | null = await loadGoal(q, learnerId);
    const effectiveGoal: GoalSettings = goal ?? {
      unit: 'ayahs',
      amount: 1,
      fixed_goal: false,
      max_daily_target: null,
      timezone: 'Africa/Lagos',
    };
    // §8.1 context inputs: learner level and current reading position (P2 #3), plus the
    // stated study-time budget (P2 #2). The level softens the reading target for early
    // readers; the position biases contextual ayah selection toward what they are reading.
    const { rows: contextRows } = await q.query<{
      level: string | null;
      position: string | null;
      daily_study_minutes: number | null;
    }>(
      `select l.level, w.position, s.daily_study_minutes
           from learners l
           left join daily_portion_settings w on w.learner_id = l.id
           left join learner_settings s on s.learner_id = l.id
          where l.id = $1`,
      [learnerId],
    );
    const context = contextRows[0];
    const currentPosition = context?.position ?? null;
    const evaluationWindowDays = cfg.habit.evaluation_window_days;
    const habitDays = await loadHabitDays(q, learnerId, date, evaluationWindowDays);
    const inactivityDays = daysSince(await lastQualifyingDateAllTime(q, learnerId), date);

    // Due vocabulary from BOTH stores, oldest due first (review queue, :415-419).
    // The two stores are not reconciled, so a lemma in both must count ONCE (cross-check P1):
    // dedupe by lemma rather than `union all`, which inflated the count and the backlog bands.
    const { rows: dueRows } = await q.query<{ n: number }>(
      `select count(*)::int as n from (
           select lemma from word_progress where learner_id = $1 and due_on <= $2::date
           union
           select lemma from user_vocab_records where learner_id = $1 and next_review_at <= $2::date
         ) d`,
      [learnerId, date],
    );
    const dueReviews = dueRows[0]?.n ?? 0;

    // Verified frequency candidates (:427-431). A lemma is `known` when it exists in
    // either progress store; it is `due` only when its next-review/local date has arrived.
    // These are INDEPENDENT: conflating them made selectNextWords' due-first branch dead.
    const { rows: candidateRows } = await q.query<{
      lemma: string;
      occurrences: number;
      last_seen: string | null;
      known: boolean;
      due: boolean;
    }>(
      `select v.lemma, v.occurrences::int,
                greatest(w.last_seen, r.last_seen)::text as last_seen,
                (w.lemma is not null or r.lemma is not null) as known,
                ((w.due_on is not null and w.due_on <= $2::date)
                 or (r.due_on is not null and r.due_on <= $2::date)) as due
           from vocab_lemma_frequency v
           left join (
             select lemma, max(started_on)::text as last_seen, min(due_on)::date as due_on
               from word_progress where learner_id = $1 group by lemma
           ) w on w.lemma = v.lemma
           left join (
             select lemma, max(introduced_at::date)::text as last_seen, min(next_review_at)::date as due_on
               from user_vocab_records where learner_id = $1 group by lemma
           ) r on r.lemma = v.lemma
          order by v.occurrences desc, v.lemma asc`,
      [learnerId, date],
    );
    const newCandidates: WordCandidate[] = candidateRows.map((c) => ({
      lemma: c.lemma,
      occurrences: c.occurrences,
      mastered: false,
      known: c.known,
      lastSeen: c.last_seen ?? undefined,
      due: c.due,
    }));

    // Contextual candidate ayahs from VERIFIED quran_words (no Arabic text stored).
    // quran_words is service-read only, so use a separate service query for candidates.
    // Read before this transaction opened (see corpusOccurrences): the candidates are every
    // lemma in vocab_lemma_frequency, so these are all of the corpus's lemma tokens.
    const occurrences: VerifiedAyahOccurrence[] = corpus;

    // "Due for contextual reinforcement": encountered/recognised but not recalled,
    // or low context score — policy, never a Quranic fact (:1230-1234 flag gates this).
    const contextLemmas = new Set<string>();
    if (cfg.personalisation.contextual_reinforcement) {
      const { rows: ctx } = await q.query<{ lemma: string }>(
        `select lemma from contextual_assessments
            where learner_id = $1 and context_understanding in ('exposed', 'recognised')
            union
           select lemma from user_vocab_records
            where learner_id = $1 and context_score < 20`,
        [learnerId],
      );
      ctx.forEach((r) => contextLemmas.add(r.lemma));
    }
    const recentLemmas = new Set(
      candidateRows
        .filter((c) => c.last_seen && c.last_seen >= addDays(date, -3))
        .map((c) => c.lemma),
    );
    const studiedLemmas = new Set(candidateRows.filter((c) => c.last_seen).map((c) => c.lemma));
    const rank = new Map(candidateRows.map((c, i) => [c.lemma, i + 1]));
    const contextualAyahs = selectContextualAyahs(occurrences, {
      dueLemmas: contextLemmas,
      recentLemmas,
      studiedLemmas,
      frequencyRank: (l) => rank.get(l) ?? Number.MAX_SAFE_INTEGER,
      limit: 10,
      nearVerseKey: currentPosition,
    });

    const plan = generateDailyPlan({
      date,
      algorithmVersion: cfg.algorithm_version,
      flags: cfg.personalisation,
      habitDays,
      habitRules: {
        evaluationWindowDays: cfg.habit.evaluation_window_days,
        goalAdjustmentDays: cfg.habit.goal_adjustment_days,
        maximumIncreasePercent: cfg.habit.maximum_increase_percent,
      },
      goal: {
        unit: effectiveGoal.unit,
        amount: effectiveGoal.amount,
        fixedGoal: effectiveGoal.fixed_goal,
        maxDailyTarget: effectiveGoal.max_daily_target,
      },
      inactivityDays,
      dueReviews,
      preferredNewWords: cfg.vocabulary.default_new_words,
      workload: {
        newWordsPerDay: cfg.vocabulary.default_new_words,
        maxNewWords: cfg.vocabulary.maximum_new_words,
        maxVocabularyReviews: cfg.vocabulary.maximum_reviews,
        minNewWords: 0,
      },
      newCandidates,
      contextualAyahs,
      availableStudyMinutes: context?.daily_study_minutes ?? null,
      learningLevel: context?.level ?? null,
    });

    const { rows: saved } = await q.query<PlanRow>(
      `insert into daily_learning_plans
           (learner_id, plan_date, reading_target, vocabulary_target, review_target,
            context_target, estimated_duration_minutes, algorithm_version)
         values ($1, $2::date, $3::jsonb, $4, $5, $6, $7, $8)
         on conflict (learner_id, plan_date) do update set
           reading_target = excluded.reading_target,
           vocabulary_target = excluded.vocabulary_target,
           review_target = excluded.review_target,
           context_target = excluded.context_target,
           estimated_duration_minutes = excluded.estimated_duration_minutes,
           algorithm_version = excluded.algorithm_version,
           plan_status = 'active', updated_at = now()
         returning id::text, learner_id::text, plan_date::text, reading_target,
                   vocabulary_target, review_target, context_target,
                   estimated_duration_minutes, algorithm_version, plan_status,
                   created_at::text, updated_at::text`,
      [
        learnerId,
        date,
        JSON.stringify(plan.readingGoal),
        plan.newVocabulary.length,
        plan.vocabularyReviews,
        plan.contextualPractice.length,
        plan.estimatedDurationMinutes,
        plan.algorithmVersion,
      ],
    );
    const planId = saved[0]!.id;
    if (force) {
      await q.query(`delete from plan_activities where plan_id = $1`, [planId]);
    }
    const { rows: activities } = await q.query<ActivityRow>(
      `insert into plan_activities
           (learner_id, plan_id, activity_type, reference_id, activity_order)
         select $1, $2, x.type, x.ref, x.ord
           from json_to_recordset($3::json) as x(type text, ref text, ord int)
         on conflict (plan_id, activity_order) do update set
           activity_type = excluded.activity_type, reference_id = excluded.reference_id
         returning id::text, activity_type, reference_id, activity_order, status, completed_at::text`,
      [
        learnerId,
        planId,
        JSON.stringify(
          plan.activities.map((a) => ({ type: a.type, ref: a.referenceId, ord: a.order })),
        ),
      ],
    );
    return { plan: saved[0]!, activities };
  });
}

/** Advance active → completed once every activity is completed or skipped (cross-check P3 #10). */
async function advancePlanStatus(q: Queryable, planId: string): Promise<void> {
  const { rows } = await q.query<{ total: number; done: number }>(
    `select count(*)::int as total,
            count(*) filter (where status in ('completed', 'skipped'))::int as done
       from plan_activities where plan_id = $1`,
    [planId],
  );
  const r = rows[0];
  if (r && r.total > 0 && r.done === r.total) {
    await q.query(
      `update daily_learning_plans set plan_status = 'completed', updated_at = now()
        where id = $1 and plan_status = 'active'`,
      [planId],
    );
  }
}

function daysSince(last: string | null, today: string): number | null {
  if (!last) return null;
  const a = Date.parse(`${last}T00:00:00Z`);
  const b = Date.parse(`${today}T00:00:00Z`);
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export async function planRoutes(app: FastifyInstance, deps: PlanRouteDeps) {
  const { db } = deps;

  app.get('/learners/:id/plans/today', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const qs = parseInput(app, z.object({ date: localDate.optional() }), req.query);
    // generate() opens its own transaction, so it runs after this one has given its
    // connection back, never inside it.
    const read = await db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const date = await planDate(deps, q, id, qs.date);
      return { date, found: await loadPlan(q, id, date) };
    });
    const plan = read.found ?? (await generate(deps, user.id, id, read.date, false));
    return response(plan.plan, plan.activities);
  });

  app.post('/learners/:id/plans/generate', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(
      app,
      z.object({
        date: localDate.optional(),
        force: z.boolean().optional().default(false),
      }),
      req.body ?? {},
    );
    const date = await db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      return planDate(deps, q, id, b.date);
    });
    const generated = await generate(deps, user.id, id, date, b.force);
    return response(generated.plan, generated.activities);
  });

  app.patch('/learners/:id/plans/activities/:activityId', async (req) => {
    const user = currentUser(req);
    const { id, activityId } = parseInput(app, activityParams, req.params);
    const b = parseInput(
      app,
      z.object({
        status: z.enum(['completed', 'skipped', 'pending']),
        request_id: z.uuid().optional(),
      }),
      req.body,
    );
    await db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      // A buffered replay must not re-stamp completed_at or re-run plan advancement.
      await withReplay({
        q,
        learnerId: id,
        requestId: b.request_id,
        endpoint: 'plan-activity',
        mutate: async () => {
          const { rows } = await q.query<{ plan_id: string }>(
            `update plan_activities set status = $1,
                completed_at = case when $1 = 'completed' then now() else null end
              where id = $2 and learner_id = $3
              returning plan_id::text`,
            [b.status, activityId, id],
          );
          const changed = rows[0];
          if (!changed) throw app.httpErrors.notFound('activity not found');
          // A skipped activity also counts toward completion of the day's plan.
          await advancePlanStatus(q, changed.plan_id);
          return { ok: true };
        },
      });
    });
    return { ok: true };
  });

  app.get('/learners/:id/plans/history', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const qs = parseInput(
      app,
      z.object({
        limit: z.coerce.number().int().min(1).max(90).default(30),
      }),
      req.query,
    );
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const { rows } = await q.query<PlanRow>(
        `select id::text, learner_id::text, plan_date::text, reading_target,
                vocabulary_target, review_target, context_target,
                estimated_duration_minutes, algorithm_version, plan_status,
                created_at::text, updated_at::text
           from daily_learning_plans where learner_id = $1
          order by plan_date desc limit $2`,
        [id, qs.limit],
      );
      return { plans: rows.map((p) => response(p, []).plan) };
    });
  });
}

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { addDays, isValidDate, localToday } from './dates.js';
import {
  adaptReadingGoal,
  calculateHabitMetrics,
  daysBetween,
  inactivityRecovery,
  type HabitDay,
} from './habit.js';
import { getActiveAlgorithmConfig, habitRules } from './algorithmConfigStore.js';

/** Version tag comes from the single active algorithm config (spec §22), not a literal. */
const algoVersion = () => getActiveAlgorithmConfig().algorithm_version;

export interface HabitRouteDeps {
  db: Db;
  now: () => Date;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
  timezone(q: Queryable, id: string): Promise<string | undefined>;
}

const learnerParams = z.object({ id: z.uuid() });
const localDate = z.string().refine(isValidDate, 'date must be YYYY-MM-DD');

export type GoalSettings = {
  unit: 'ayahs' | 'pages' | 'minutes' | 'juz';
  amount: number;
  fixed_goal: boolean;
  max_daily_target: number | null;
  timezone: string;
};

export async function loadGoal(q: Queryable, id: string): Promise<GoalSettings | null> {
  const { rows } = await q.query<GoalSettings>(
    `select unit, amount, fixed_goal, max_daily_target, timezone
       from daily_portion_settings where learner_id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Aggregate every source of reading activity into one HabitDay per local date.
 * - habit_daily_summaries is the canonical store written by session logging.
 * - daily_portion_days / reading_time provide back-compat for data logged before this engine.
 * A day qualifies only when real ayah progress exists (never time alone).
 */
export async function loadHabitDays(
  q: Queryable,
  id: string,
  today: string,
  windowDays: number,
): Promise<HabitDay[]> {
  const start = addDays(today, -(windowDays - 1));
  const { rows } = await q.query<{
    date: string;
    ayahs_read: number;
    seconds: number;
    sessions: number;
    target_met: boolean;
    rest_day: boolean;
  }>(
    `with days as (
       select generate_series($2::date, $3::date, interval '1 day')::date as date
     ),
     summary as (
       select activity_date as date,
              sum(ayahs_read)::int as ayahs_read,
              sum(reading_duration_seconds)::int as seconds,
              sum(reading_sessions)::int as sessions,
              bool_or(target_completed) as target_met,
              bool_or(rest_day) as rest_day
         from habit_daily_summaries
        where learner_id = $1 and activity_date between $2 and $3
        group by activity_date
     ),
     legacy as (
       select w.local_date as date,
              coalesce(a.n, 0)::int as ayahs_read,
              coalesce(t.seconds, 0)::int as seconds,
              case when coalesce(a.n, 0) > 0 then 1 else 0 end as sessions,
              w.completed as target_met,
              false as rest_day
         from daily_portion_days w
         left join (
           select local_date, count(distinct verse_key)::int as n
             from daily_portion_ayah_done
            where learner_id = $1 and way = 'read' and local_date between $2 and $3
            group by local_date
         ) a on a.local_date = w.local_date
         left join reading_time t
           on t.local_date = w.local_date and t.learner_id = $1
        where w.learner_id = $1 and w.local_date between $2 and $3
     ),
     merged as (
       select date, ayahs_read, seconds, sessions, target_met, rest_day from summary
       union all
       select date, ayahs_read, seconds, sessions, target_met, rest_day from legacy
       where date not in (select date from summary)
     )
     select d.date::text as date,
            coalesce(m.ayahs_read, 0)::int as ayahs_read,
            coalesce(m.seconds, 0)::int as seconds,
            coalesce(m.sessions, 0)::int as sessions,
            coalesce(m.target_met, false) as target_met,
            coalesce(m.rest_day, false) as rest_day
       from days d left join merged m on m.date = d.date
      order by d.date`,
    [id, start, today],
  );
  return rows.map((r) => ({
    date: r.date,
    ayahsRead: r.ayahs_read,
    seconds: r.seconds,
    sessions: r.sessions,
    targetMet: r.target_met,
    restDay: r.rest_day,
  }));
}

/**
 * Last qualifying day across ALL history, not just the 28-day display window. Without
 * this, a learner returning after >28 days has no qualifying day in the slice, looks
 * "active", and never gets the reassess/restart recovery the spec requires (§10 :482).
 */
export async function lastQualifyingDateAllTime(q: Queryable, id: string): Promise<string | null> {
  const { rows } = await q.query<{ date: string }>(
    `select max(d)::text as date from (
       select max(activity_date) as d from habit_daily_summaries
         where learner_id = $1 and ayahs_read > 0
       union all
       -- any way counts here: a Learner who memorized today was active, so no recovery nudge
       select max(local_date) as d from daily_portion_ayah_done where learner_id = $1
     ) x where d is not null`,
    [id],
  );
  return rows[0]?.date ?? null;
}

/** Derive the weekly goal adjustment from the last 7 real days. */
function weeklyAdjustment(
  days: HabitDay[],
  today: string,
  goal: GoalSettings,
  inactivityDays: number | null,
) {
  const from = addDays(today, -6);
  const last7 = days.filter((d) => d.date >= from && d.date <= today);
  const qualifying = last7.filter((d) => d.ayahsRead > 0);
  const restDaysLast7 = last7.filter((d) => d.restDay).length;
  // Rest days and "today not yet over" are not counted as failures.
  const achievementsLast7 = qualifying.filter((d) => d.targetMet).length;
  const cfg = getActiveAlgorithmConfig();
  const rules = habitRules(cfg);
  const metrics = calculateHabitMetrics(days, today, undefined, rules);
  // Use the all-time last activity so long absences (>28d) still engage recovery.
  metrics.inactivity_days = inactivityDays;

  const result = adaptReadingGoal(
    {
      achievementsLast7,
      currentAmount: goal.amount,
      fixedGoal: goal.fixed_goal,
      maxDailyTarget: goal.max_daily_target,
      unit: goal.unit,
      inactivityDays,
      restDaysLast7,
    },
    rules,
  );
  return { result, metrics };
}

/** How old a reading session may be when it reaches the server (an offline phone queues them). */
export const SESSION_MAX_AGE_DAYS = 30;

export async function habitRoutes(app: FastifyInstance, deps: HabitRouteDeps) {
  const { db } = deps;

  async function requireGoal(q: Queryable, id: string): Promise<GoalSettings> {
    const goal = await loadGoal(q, id);
    if (!goal) throw app.httpErrors.conflict('Set a daily goal first');
    return goal;
  }

  // GET /learners/:id/habits/dashboard — metrics + recovery + current goal/recommendation.
  app.get('/learners/:id/habits/dashboard', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const q0 = parseInput(app, z.object({ date: localDate.optional() }), req.query);
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const goal = await requireGoal(q, id);
      const today = deps.resolveToday(q0.date, goal.timezone);
      const days = await loadHabitDays(q, id, today, 28);
      const lastActive = await lastQualifyingDateAllTime(q, id);
      const inactivityDays = lastActive ? daysBetween(lastActive, today) : null;
      const { result, metrics } = weeklyAdjustment(days, today, goal, inactivityDays);

      const { rows: recs } = await q.query(
        `select recommended_amount, adjustment, reason, algo_version, created_at
           from habit_goal_recommendations where learner_id = $1`,
        [id],
      );

      return {
        today: {
          date: today,
          ...(days.find((d) => d.date === today) ?? {
            ayahsRead: 0,
            seconds: 0,
            sessions: 0,
            targetMet: false,
          }),
        },
        goal: {
          unit: goal.unit,
          amount: goal.amount,
          fixed: goal.fixed_goal,
          max_daily_target: goal.max_daily_target,
        },
        metrics,
        recovery: inactivityRecovery(inactivityDays),
        recommendation: recs[0]
          ? { ...recs[0], created_at: new Date(recs[0].created_at).toISOString() }
          : { ...result, algo_version: algoVersion(), autoApply: false },
      };
    });
  });

  // GET /learners/:id/habits/consistency — 7- and 28-day statistics only.
  app.get('/learners/:id/habits/consistency', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const q0 = parseInput(app, z.object({ date: localDate.optional() }), req.query);
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const goal = await requireGoal(q, id);
      const today = deps.resolveToday(q0.date, goal.timezone);
      const days = await loadHabitDays(q, id, today, 28);
      const metrics = calculateHabitMetrics(days, today);
      return {
        date: today,
        consistency_28d: metrics.consistency_pct,
        goal_completion_28d: metrics.goal_completion_pct,
        qualifying_days_7: metrics.qualifying_days_7,
        qualifying_days_28: metrics.qualifying_days_28,
        sessions_7: metrics.sessions_7,
        active_seconds_7: metrics.active_seconds_7,
        weekly_consistent: metrics.weekly_consistent,
        days: days.map((d) => ({
          date: d.date,
          qualifying: d.ayahsRead > 0,
          target_met: d.targetMet,
          ayahs_read: d.ayahsRead,
          seconds: d.seconds,
        })),
      };
    });
  });

  // GET /learners/:id/habits/goal — current goal and any pending, unaccepted proposal.
  app.get('/learners/:id/habits/goal', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const goal = await requireGoal(q, id);
      const { rows } = await q.query(
        `select recommended_amount, adjustment, reason, algo_version, created_at
           from habit_goal_recommendations where learner_id = $1`,
        [id],
      );
      return {
        goal: {
          unit: goal.unit,
          amount: goal.amount,
          fixed: goal.fixed_goal,
          max_daily_target: goal.max_daily_target,
        },
        pending: rows[0] ?? null,
      };
    });
  });

  // PATCH /learners/:id/habits/goal — learner settings; accepting a proposal applies it.
  const patchGoal = z
    .object({
      amount: z.number().int().min(1).max(604).optional(),
      fixed_goal: z.boolean().optional(),
      max_daily_target: z.number().int().min(1).max(604).nullable().optional(),
      accept_adjustment: z.boolean().optional(),
      rest_day: z.boolean().optional(),
      date: localDate.optional(),
    })
    .strict();

  app.patch('/learners/:id/habits/goal', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    // This writes the Daily Portion amount, which decides when a child's Quran Lock opens, so
    // like PUT /daily-portion it is the Parent's alone: a Child Device may read it, not set it.
    if (req.child) {
      return reply.status(403).send({
        error: { code: 'parent_only', message: 'Only a parent can change the Daily Portion' },
      });
    }
    const b = parseInput(app, patchGoal, req.body);
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const goal = await requireGoal(q, id);
      const { rows: recs } = await q.query<{
        recommended_amount: number;
        adjustment: string;
        reason: string;
        algo_version: string;
      }>('select * from habit_goal_recommendations where learner_id = $1', [id]);
      const rec = recs[0];

      if (b.accept_adjustment && rec) {
        // Re-validate against CURRENT settings: a proposal made before the learner set a
        // fixed goal or lowered their max must never be applied (spec §4.4 :162-163).
        const valid =
          !goal.fixed_goal &&
          rec.recommended_amount >= 1 &&
          (goal.max_daily_target == null || rec.recommended_amount <= goal.max_daily_target);
        if (valid) {
          await q.query(
            `update daily_portion_settings set amount = $2, last_adjusted_on = current_date,
               goal_adjustment_algo_version = $3, updated_at = now()
             where learner_id = $1`,
            [id, rec.recommended_amount, rec.algo_version],
          );
        }
        // Accepting, or rejecting an invalid/stale proposal, clears it either way.
        await q.query('delete from habit_goal_recommendations where learner_id = $1', [id]);
      } else {
        if (b.amount !== undefined) {
          if (goal.unit === 'juz' && b.amount > 30) {
            throw app.httpErrors.badRequest('juz amount is at most 30');
          }
          await q.query(
            `update daily_portion_settings set amount = $2, updated_at = now() where learner_id = $1`,
            [id, b.amount],
          );
        }
        // Rejecting an adjustment simply clears the proposal; the goal is unchanged.
        if (b.accept_adjustment === false) {
          await q.query('delete from habit_goal_recommendations where learner_id = $1', [id]);
        }
      }

      if (b.fixed_goal !== undefined || b.max_daily_target !== undefined) {
        await q.query(
          `update daily_portion_settings set
             fixed_goal = coalesce($2, fixed_goal),
             max_daily_target = case when $3 then $4 else max_daily_target end,
             updated_at = now()
           where learner_id = $1`,
          [id, b.fixed_goal ?? null, b.max_daily_target !== undefined, b.max_daily_target ?? null],
        );
      }

      if (b.rest_day !== undefined) {
        const today = deps.resolveToday(b.date, goal.timezone);
        await q.query(
          `insert into habit_daily_summaries (learner_id, activity_date, rest_day)
           values ($1, $2, $3)
           on conflict (learner_id, activity_date) do update set rest_day = $3, updated_at = now()`,
          [id, today, b.rest_day],
        );
      }

      const updated = await requireGoal(q, id);
      return {
        goal: {
          unit: updated.unit,
          amount: updated.amount,
          fixed: updated.fixed_goal,
          max_daily_target: updated.max_daily_target,
        },
      };
    });
  });

  // POST /learners/:id/habits/recalculate — (re)compute and store the weekly proposal.
  app.post('/learners/:id/habits/recalculate', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const q0 = parseInput(app, z.object({ date: localDate.optional() }), req.query);
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const goal = await requireGoal(q, id);
      const today = deps.resolveToday(q0.date, goal.timezone);
      const days = await loadHabitDays(q, id, today, 28);
      const lastActive = await lastQualifyingDateAllTime(q, id);
      const inactivityDays = lastActive ? daysBetween(lastActive, today) : null;
      const { result, metrics } = weeklyAdjustment(days, today, goal, inactivityDays);

      await q.query(
        `insert into habit_goal_recommendations
           (learner_id, current_amount, recommended_amount, adjustment, reason, algo_version, created_at)
         values ($1, $2, $3, $4, $5, $6, now())
         on conflict (learner_id) do update set
           current_amount = $2, recommended_amount = $3, adjustment = $4,
           reason = $5, algo_version = $6, created_at = now()`,
        [
          id,
          goal.amount,
          result.recommendedAmount,
          result.adjustment,
          result.reason,
          algoVersion(),
        ],
      );

      return {
        date: today,
        recommendation: { ...result, algo_version: algoVersion() },
        recovery: inactivityRecovery(inactivityDays),
        metrics,
      };
    });
  });

  // POST /learners/:id/reading/sessions — log a completed session (idempotent by request_id).
  app.post('/learners/:id/reading/sessions', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(
      app,
      z
        .object({
          request_id: z.uuid(),
          started_at: z.iso.datetime(),
          ended_at: z.iso.datetime(),
          start_surah: z.number().int().min(1).max(114).optional(),
          start_ayah: z.number().int().min(1).max(286).optional(),
          end_surah: z.number().int().min(1).max(114).optional(),
          end_ayah: z.number().int().min(1).max(286).optional(),
          ayahs_completed: z.number().int().min(0).max(6236).default(0),
          pages_completed: z.number().min(0).max(604).default(0),
          active_duration_seconds: z.number().int().min(0).max(86400).default(0),
          reading_mode: z.string().min(1).max(24).optional(),
        })
        .strict(),
      req.body,
    );
    const started = new Date(b.started_at).getTime();
    const ended = new Date(b.ended_at).getTime();
    if (ended < started) {
      throw app.httpErrors.badRequest('ended_at precedes started_at');
    }
    // A session counts toward the day it started on, so an open-ended start time would let a
    // client fill in missed days long after (or before) the fact. Allow what an offline phone
    // can really queue: up to SESSION_MAX_AGE_DAYS old, no session longer than a day, and a
    // few minutes of clock skew into the future.
    const nowMs = deps.now().getTime();
    if (started < nowMs - SESSION_MAX_AGE_DAYS * 86_400_000) {
      throw app.httpErrors.badRequest(`started_at is more than ${SESSION_MAX_AGE_DAYS} days ago`);
    }
    if (ended > nowMs + 10 * 60_000) {
      throw app.httpErrors.badRequest('ended_at is in the future');
    }
    if (ended - started > 86_400_000) {
      throw app.httpErrors.badRequest('a session may not last more than a day');
    }
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      const tz = await deps.timezone(q, id);
      // A session belongs to the local day it STARTED on — derived only from the
      // timestamp, so clients cannot attribute sessions to arbitrary days.
      const today = localToday(tz ?? 'Africa/Lagos', new Date(b.started_at));
      const values = [
        id,
        b.request_id,
        b.started_at,
        b.ended_at,
        b.start_surah ?? null,
        b.start_ayah ?? null,
        b.end_surah ?? null,
        b.end_ayah ?? null,
        b.ayahs_completed,
        b.pages_completed,
        b.active_duration_seconds,
        b.reading_mode ?? null,
        today,
      ];

      // Idempotency: a replayed request_id returns the stored session without writing again.
      const { rows: existing } = await q.query(
        `select id, local_date as date, ayahs_completed, created_at
           from reading_sessions where learner_id = $1 and request_id = $2`,
        [id, b.request_id],
      );
      if (existing[0]) {
        reply.code(200);
        return { session: existing[0], replayed: true };
      }

      const { rows } = await q.query<{
        id: string;
        date: string;
        ayahs_completed: number;
        created_at: Date;
      }>(
        `insert into reading_sessions
           (learner_id, request_id, started_at, ended_at, start_surah, start_ayah,
            end_surah, end_ayah, ayahs_completed, pages_completed,
            active_duration_seconds, reading_mode, local_date)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         on conflict (learner_id, request_id) do nothing
         returning id, local_date as date, ayahs_completed, created_at`,
        values,
      );
      if (!rows[0]) {
        const { rows: raced } = await q.query(
          `select id, local_date as date, ayahs_completed, created_at
             from reading_sessions where learner_id = $1 and request_id = $2`,
          [id, b.request_id],
        );
        return { session: raced[0], replayed: true };
      }
      const session = {
        ...rows[0],
        created_at: new Date(rows[0].created_at).toISOString(),
      };

      // Roll the session up into the canonical daily summary. Target completion is
      // derived from this day's cumulative ayah progress against the canonical goal.
      const goal = await loadGoal(q, id);
      await q.query(
        `insert into habit_daily_summaries
           (learner_id, activity_date, reading_sessions, ayahs_read, pages_read,
            reading_duration_seconds, target_value, target_completed, updated_at)
         values ($1, $2, 1, $3, $4, $5, $6, $7, now())
         on conflict (learner_id, activity_date) do update set
           reading_sessions = habit_daily_summaries.reading_sessions + 1,
           ayahs_read = habit_daily_summaries.ayahs_read + $3,
           pages_read = habit_daily_summaries.pages_read + $4,
           reading_duration_seconds = habit_daily_summaries.reading_duration_seconds + $5,
           target_completed = habit_daily_summaries.target_completed
             or ($6 is not null and $6 > 0 and (habit_daily_summaries.ayahs_read + $3) >= $6),
           updated_at = now()`,
        [
          id,
          today,
          b.ayahs_completed,
          b.pages_completed,
          b.active_duration_seconds,
          goal?.amount ?? null,
          goal ? b.ayahs_completed >= goal.amount : false,
        ],
      );

      reply.code(201);
      return { session, replayed: false };
    });
  });
}

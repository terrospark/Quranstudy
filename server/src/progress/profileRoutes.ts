/**
 * QHVLE Phase 5 — one aggregate per-learner profile endpoint (spec §16-17, §19).
 *
 * One authenticated call returns identity + every progress domain (reading, habit,
 * vocabulary, hifz, today's plan). Replaces ~10 separate hooks on dashboard mount.
 * All maths is done on the server from real stored data; no samples, no AI-generated
 * scripture (:1420-1429). C and G are returned separately (:141-142).
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { calculateHabitMetrics } from './habit.js';
import { lastQualifyingDateAllTime, loadHabitDays, loadGoal } from './habitRoutes.js';
import { computeStreak } from './streak.js';
import { juzOf } from './target.js';
import { loadReflections, reflectionFor } from '../reflections/reflections.js';
import { getActiveAlgorithmConfig } from './algorithmConfigStore.js';
import {
  stageCounts,
  profileMetrics,
  type ProfileMetrics,
  type ProfileVocabulary,
} from './profile.js';

/** Curated daily reflection references — static content, loaded once (no Quran text produced). */
const REFLECTIONS = loadReflections();

export interface ProfileRouteDeps {
  db: Db;
  now: () => Date;
  ownLearner(q: Queryable, id: string): Promise<void>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
  timezone(q: Queryable, id: string): Promise<string | undefined>;
}

const learnerParams = z.object({ id: z.uuid() });
const localDate = z
  .string()
  .refine((s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s), 'date must be YYYY-MM-DD');

type IdentityRow = {
  id: string;
  kind: string;
  nickname: string | null;
  display_name: string | null;
  age_band: string | null;
  level: string | null;
  goal: string | null;
  child_mode: boolean;
  avatar_key: string | null;
  created_at: string;
  timezone: string | null;
};

/**
 * GET /learners/:id/profile — the learner's entire progress in one authenticated response.
 * `date` (client local day) is advisory; the stored timezone decides the reading day.
 */
export async function profileRoutes(app: FastifyInstance, deps: ProfileRouteDeps) {
  const { db } = deps;

  app.get('/learners/:id/profile', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const q0 = parseInput(app, z.object({ date: localDate.optional() }), req.query);

    // quran_lemmas is a service-only reference table; read its verified count outside RLS.
    const total = await db.asService(async (q) => {
      const { rows } = await q.query<{ total: number }>(
        `select count(*)::int as total from quran_lemmas where verification_status = 'verified'`,
      );
      return rows[0]?.total ?? 0;
    });

    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);

      const { rows: identityRows } = await q.query<IdentityRow>(
        `select l.id::text, l.kind, l.nickname, a.display_name, l.age_band, l.level, l.goal,
                l.child_mode, l.avatar_key, l.created_at::text, w.timezone
           from learners l
           left join accounts a on a.id = l.account_id
           left join daily_portion_settings w on w.learner_id = l.id
          where l.id = $1`,
        [id],
      );
      const identity = identityRows[0]!;
      const today = deps.resolveToday(q0.date, identity.timezone ?? undefined);

      // --- Reading (mirrors GET /reading/stats so the mobile parser maps directly) --------
      const { rows: readingChapters } = await q.query<{
        chapter: number;
        read: number;
        last_verse: number;
        last_date: string;
      }>(
        `select split_part(verse_key, ':', 1)::int as chapter,
                count(distinct verse_key)::int as read,
                max(split_part(verse_key, ':', 2)::int) as last_verse,
                to_char(max(local_date), 'YYYY-MM-DD') as last_date
           from daily_portion_ayah_done where learner_id = $1 and way = 'read'
          group by 1 order by max(local_date) desc, 1`,
        [id],
      );
      const { rows: timeRows } = await q.query<{ seconds: number }>(
        `select coalesce(sum(seconds), 0)::int as seconds from reading_time where learner_id = $1`,
        [id],
      );
      const { rows: posRows } = await q.query<{ position: string | null }>(
        `select position from daily_portion_settings where learner_id = $1`,
        [id],
      );
      const ayatRead = readingChapters.reduce((n, c) => n + c.read, 0);
      const reading = {
        ayat_read: ayatRead,
        seconds: timeRows[0]?.seconds ?? 0,
        chapters: readingChapters.map((c) => ({
          chapter: c.chapter,
          read: c.read,
          last_verse: c.last_verse,
          last_date: c.last_date,
        })),
        last_position: posRows[0]?.position ?? null,
      };

      // --- Habit (spec §4.3-4.4) ----------------------------------------------------------
      const days = await loadHabitDays(q, id, today, 28);
      const goal = await loadGoal(q, id);
      let habit: Record<string, unknown> | null = null;
      let metricsForAnalytics: ProfileMetrics['targetCompletion'] = 0;
      let qualifying28 = 0;
      let seconds28 = 0;
      if (goal) {
        const lastActive = await lastQualifyingDateAllTime(q, id);
        const metrics = calculateHabitMetrics(days, today);
        qualifying28 = metrics.qualifying_days_28;
        seconds28 = days.reduce((n, d) => n + Math.max(0, d.seconds), 0);
        metricsForAnalytics = metrics.goal_completion_pct / 100;
        habit = {
          goal: {
            unit: goal.unit,
            amount: goal.amount,
            fixed: goal.fixed_goal,
            max_daily_target: goal.max_daily_target,
          },
          consistency_28d: metrics.consistency_pct,
          goal_completion_28d: metrics.goal_completion_pct,
          qualifying_days_7: metrics.qualifying_days_7,
          qualifying_days_28: qualifying28,
          weekly_consistent: metrics.weekly_consistent,
          last_qualifying_date: lastActive,
        };
      }

      // --- Vocabulary (rich 6-stage records; legacy word_progress for due/completeness) --
      const { rows: vocabRows } = await q.query<{
        learning_state: string;
        recognition_score: number;
        meaning_score: number;
        context_score: number;
        retention_score: number;
      }>(
        `select learning_state, recognition_score, meaning_score, context_score, retention_score
           from user_vocab_records where learner_id = $1`,
        [id],
      );
      const stages = stageCounts(vocabRows);
      const avg = (
        key: 'recognition_score' | 'meaning_score' | 'context_score' | 'retention_score',
      ) => {
        const values = vocabRows
          .map((r) => Number(r[key]))
          .filter((n) => Number.isFinite(n) && n > 0);
        return values.length
          ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 1000) / 1000
          : null;
      };
      const { rows: legacyRows } = await q.query<{
        mastered: number;
        learning: number;
        due: number;
      }>(
        `select count(*) filter (where state = 'mastered')::int as mastered,
                count(*) filter (where state = 'learning')::int as learning,
                count(*) filter (where due_on <= $2::date)::int as due
           from word_progress where learner_id = $1`,
        [id, today],
      );
      const { rows: richDueRows } = await q.query<{ due: number }>(
        `select count(*)::int as due
           from user_vocab_records
          where learner_id = $1 and next_review_at <= $2::date`,
        [id, today],
      );
      const due = Math.max(legacyRows[0]?.due ?? 0, richDueRows[0]?.due ?? 0);
      const vocabulary: ProfileVocabulary = {
        introduced:
          (stages.introduced ?? 0) +
          (stages.learning ?? 0) +
          (stages.developing ?? 0) +
          (stages.established ?? 0) +
          (stages.mastered ?? 0),
        learning: stages.learning ?? 0,
        establishedMastered: (stages.established ?? 0) + (stages.mastered ?? 0),
        total,
        due,
        stageCounts: stages,
        dimensions: {
          recognition: avg('recognition_score'),
          meaning: avg('meaning_score'),
          context: avg('context_score'),
          retention: avg('retention_score'),
        },
      };

      // --- Hifz ---------------------------------------------------------------------------
      const { rows: hifzRows } = await q.query<{
        memorized: number;
        learning: number;
      }>(
        `select count(*) filter (where status = 'memorized')::int as memorized,
                count(*) filter (where status = 'learning')::int as learning
           from ayah_progress where learner_id = $1`,
        [id],
      );

      // --- Today's plan (may be absent; never generate here — read-only aggregate) --------
      const { rows: planRows } = await q.query<{
        id: string;
        date: string;
        status: string;
        reading: unknown;
        vocabulary: { due_reviews: number; new_words: number; context_exercises: number };
        estimated_duration_minutes: number | null;
      }>(
        `select id::text, plan_date::text as date, plan_status as status, reading_target as reading,
                json_build_object('due_reviews', review_target, 'new_words', vocabulary_target,
                                  'context_exercises', context_target) as vocabulary,
                estimated_duration_minutes
           from daily_learning_plans where learner_id = $1 and plan_date = $2::date`,
        [id, today],
      );
      const planRow = planRows[0];
      const todayPlan = planRow
        ? {
            id: planRow.id,
            date: planRow.date,
            status: planRow.status,
            reading: planRow.reading,
            vocabulary: planRow.vocabulary,
            estimatedDurationMinutes: planRow.estimated_duration_minutes,
          }
        : null;

      // --- §19 analytics -------------------------------------------------------------------
      const { rows: reviewRows } = await q.query<{
        reviews: number;
        correct: number;
        days: number;
      }>(
        `select coalesce(sum(total_reviews), 0)::int as reviews,
                coalesce(sum(correct_reviews), 0)::int as correct,
                count(distinct last_reviewed_on)::int as days
           from user_vocab_records
          where learner_id = $1 and last_reviewed_on >= $2::date`,
        [id, today.slice(0, 8) + '01'],
      );
      const contextScores = vocabRows.map((r) => Number(r.context_score)).filter((n) => n > 0);
      const analytics = profileMetrics({
        qualifyingDays28: qualifying28,
        goalCompletion28d: metricsForAnalytics,
        totalSeconds28d: seconds28,
        wordsIntroduced: vocabulary.introduced,
        wordsRetained: vocabulary.establishedMastered,
        correctReviews: reviewRows[0]?.correct ?? 0,
        totalReviews: reviewRows[0]?.reviews ?? 0,
        reviewDays28: reviewRows[0]?.days ?? 0,
        contextScores,
      });

      // --- Enrichment (Hafiz profile): streak, activity, Hifz detail, badges, lessons, plan history ---
      // Forgiving streak from completed daily portion days (spec §4.3).
      const { rows: dailyPortionCompletedRows } = await q.query<{ local_date: string }>(
        `select to_char(local_date, 'YYYY-MM-DD') as local_date from daily_portion_days
          where learner_id = $1 and completed = true order by local_date`,
        [id],
      );
      const streak = computeStreak(
        dailyPortionCompletedRows.map((r) => r.local_date),
        today,
      );
      const activity = days.map((d) => ({
        date: d.date,
        ayahsRead: d.ayahsRead,
        seconds: d.seconds,
        sessions: d.sessions,
        targetMet: d.targetMet,
        restDay: d.restDay ?? false,
        dailyPortionCompleted: dailyPortionCompletedRows.some((w) => w.local_date === d.date),
      }));

      // Hifz per-surah / per-juz breakdown and memorization target.
      const { rows: byChapter } = await q.query<{
        chapter: number;
        learning: number;
        memorized: number;
      }>(
        `select chapter, count(*) filter (where status = 'learning')::int as learning,
                count(*) filter (where status = 'memorized')::int as memorized
           from ayah_progress where learner_id = $1 group by chapter order by chapter`,
        [id],
      );
      const { rows: byJuz } = await q.query<{ juz: number; learning: number; memorized: number }>(
        `select juz, count(*) filter (where status = 'learning')::int as learning,
                count(*) filter (where status = 'memorized')::int as memorized
           from ayah_progress where learner_id = $1 group by juz order by juz`,
        [id],
      );
      const { rows: targetRows } = await q.query<{
        scope: 'juz' | 'surahs';
        juz: number | null;
        from_chapter: number | null;
        to_chapter: number | null;
        weekly_pace: number | null;
      }>(
        `select scope, juz, from_chapter, to_chapter, weekly_pace
           from memorization_targets where learner_id = $1`,
        [id],
      );
      const targetRow = targetRows[0];
      const { rows: memorizedRows } = await q.query<{
        verse_key: string;
        memorized_at: string | null;
      }>(
        `select verse_key, memorized_at::text from ayah_progress
          where learner_id = $1 and status = 'memorized'`,
        [id],
      );
      let target: Record<string, unknown> | null = null;
      if (targetRow) {
        const inScope = (verseKey: string) => {
          const c = Number(verseKey.split(':')[0]);
          return targetRow.scope === 'juz'
            ? juzOf(verseKey) === targetRow.juz
            : c >= (targetRow.from_chapter ?? 0) && c <= (targetRow.to_chapter ?? 0);
        };
        const scoped = memorizedRows.filter((r) => inScope(r.verse_key));
        const weekAgo = Date.now() - 7 * 86_400_000;
        const thisWeek = scoped.filter(
          (r) => r.memorized_at && new Date(r.memorized_at).getTime() > weekAgo,
        ).length;
        target = {
          scope: targetRow.scope,
          juz: targetRow.juz,
          fromChapter: targetRow.from_chapter,
          toChapter: targetRow.to_chapter,
          weeklyPace: targetRow.weekly_pace,
          memorizedInScope: scoped.length,
          thisWeek,
          paceStatus:
            targetRow.weekly_pace == null
              ? null
              : thisWeek >= targetRow.weekly_pace
                ? 'on_pace'
                : 'behind',
        };
      }

      // Badges and lesson progress (achievements section).
      const { rows: badgeRows } = await q.query<{ badge_key: string; awarded_at: string }>(
        `select badge_key, awarded_at::text from badges where learner_id = $1 order by awarded_at`,
        [id],
      );
      const { rows: lessonRows } = await q.query<{ lesson_id: string; stars: number }>(
        `select lesson_id, stars from lesson_progress where learner_id = $1 order by lesson_id`,
        [id],
      );

      // Recent plan history (journey timeline).
      const { rows: planHistoryRows } = await q.query<{
        id: string;
        date: string;
        status: string;
        total: number;
        completed: number;
      }>(
        `select p.id::text, p.plan_date::text as date, p.plan_status as status,
                count(a.id)::int as total,
                count(a.id) filter (where a.status = 'completed')::int as completed
           from daily_learning_plans p
           left join plan_activities a on a.plan_id = p.id
          where p.learner_id = $1
          group by p.id order by p.plan_date desc limit 30`,
        [id],
      );

      return {
        identity: {
          id: identity.id,
          kind: identity.kind,
          displayName: identity.nickname ?? identity.display_name ?? 'Learner',
          ageBand: identity.age_band,
          level: identity.level,
          goal: identity.goal,
          childMode: identity.child_mode,
          avatarKey: identity.avatar_key,
          createdAt: identity.created_at,
          timezone: identity.timezone,
        },
        date: today,
        reading,
        habit,
        vocabulary,
        hifz: { memorized: hifzRows[0]?.memorized ?? 0, learning: hifzRows[0]?.learning ?? 0 },
        todayPlan,
        analytics,
        algorithmVersion: getActiveAlgorithmConfig().algorithm_version,
        streak: {
          current: streak.current,
          longest: streak.longest,
          lastCompleted: streak.lastCompleted,
          graceAvailable: streak.graceAvailable,
        },
        activity,
        hifzDetail: { chapters: byChapter, juzs: byJuz, target },
        badges: badgeRows.map((b) => ({ badgeKey: b.badge_key, awardedAt: b.awarded_at })),
        lessons: lessonRows.map((l) => ({ lessonId: l.lesson_id, stars: l.stars })),
        planHistory: planHistoryRows.map((p) => ({
          id: p.id,
          date: p.date,
          status: p.status,
          activitiesTotal: p.total,
          activitiesCompleted: p.completed,
        })),
        reflection: reflectionFor(REFLECTIONS, today),
      };
    });
  });
}

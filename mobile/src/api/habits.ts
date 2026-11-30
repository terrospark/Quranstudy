import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { LIVE_STALE_MS, localDate } from './queries';
import { writeOrQueue } from '../sync/queue';
import type {
  HabitConsistency,
  HabitDashboard,
  HabitGoalResponse,
  GoalAdjustment,
  HabitRecovery,
  LoggedSession,
  ReadingSessionInput,
  HabitMetrics,
  GoalRecommendation,
  HabitRecalculation,
} from './types';

// Reading habit engine (QHVLE Phase 1). All parsers are tolerant: a missing or
// malformed field falls back to a safe default so the reader never crashes on a
// partially-synced server. Only the server computes habit rules (spec §14).

const HABIT_KEYS = {
  dashboard: (learnerId: string | null) => ['habits-dashboard', learnerId] as const,
  consistency: (learnerId: string | null) => ['habits-consistency', learnerId] as const,
  goal: (learnerId: string | null) => ['habits-goal', learnerId] as const,
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const bool = (v: unknown): boolean => v === true;

const recoveryDefault: HabitRecovery = { mode: 'none', recommendedAmount: null, reason: '' };

export function parseHabitRecovery(v: unknown): HabitRecovery {
  const o = obj(v);
  const mode = str(o.mode, 'none');
  return {
    mode: mode === 'smaller_goal' || mode === 'manageable_restart' || mode === 'reassess' ? mode : 'none',
    recommendedAmount: typeof o.recommendedAmount === 'number' ? o.recommendedAmount : null,
    reason: str(o.reason),
  };
}

export function parseHabitMetrics(v: unknown): HabitMetrics {
  const metrics = obj(v);
  return {
    consistency_pct: num(metrics.consistency_pct),
    goal_completion_pct: num(metrics.goal_completion_pct),
    qualifying_days_7: num(metrics.qualifying_days_7),
    qualifying_days_28: num(metrics.qualifying_days_28),
    target_days_7: num(metrics.target_days_7),
    target_days_28: num(metrics.target_days_28),
    sessions_7: num(metrics.sessions_7),
    active_seconds_7: num(metrics.active_seconds_7),
    window_days: num(metrics.window_days, 28) || 28,
    last_qualifying_date: typeof metrics.last_qualifying_date === 'string' ? metrics.last_qualifying_date : null,
    inactivity_days: typeof metrics.inactivity_days === 'number' ? metrics.inactivity_days : null,
    weekly_consistent: bool(metrics.weekly_consistent),
  };
}

export function parseRecommendation(v: unknown): GoalRecommendation {
  const rec = obj(v);
  return {
    adjustment: str(rec.adjustment, 'none') as GoalRecommendation['adjustment'],
    recommendedAmount: num(rec.recommendedAmount, num(rec.recommended_amount, 1)),
    reason: str(rec.reason),
    autoApply: false,
    algo_version: typeof rec.algo_version === 'string' ? rec.algo_version : undefined,
    current_amount: typeof rec.current_amount === 'number' ? rec.current_amount : undefined,
    created_at: typeof rec.created_at === 'string' ? rec.created_at : undefined,
  };
}

export function parseHabitRecalculation(v: unknown): HabitRecalculation {
  const o = obj(v);
  return {
    date: str(o.date, localDate()),
    recommendation: parseRecommendation(o.recommendation),
    recovery: parseHabitRecovery(o.recovery),
    metrics: parseHabitMetrics(o.metrics),
  };
}

export function parseHabitDashboard(v: unknown): HabitDashboard {
  const o = obj(v);
  const goal = obj(o.goal);
  const today = obj(o.today);
  return {
    today: {
      date: str(today.date, localDate()),
      // The dashboard route mirrors the day shape used by /habits/consistency.
      qualifying: bool(today.qualifying ?? (num(today.ayahsRead) > 0)),
      target_met: bool(today.target_met ?? today.targetMet),
      ayahs_read: num(today.ayahs_read ?? today.ayahsRead),
      seconds: num(today.seconds),
    },
    goal: {
      unit: str(goal.unit, 'ayahs') as HabitDashboard['goal']['unit'],
      amount: num(goal.amount, 1) || 1,
      fixed: bool(goal.fixed),
      max_daily_target: typeof goal.max_daily_target === 'number' ? goal.max_daily_target : null,
    },
    metrics: parseHabitMetrics(o.metrics),
    recovery: parseHabitRecovery(o.recovery ?? recoveryDefault),
    recommendation: parseRecommendation(o.recommendation),
  };
}

export function parseHabitConsistency(v: unknown): HabitConsistency {
  const o = obj(v);
  const days = Array.isArray(o.days) ? o.days : [];
  return {
    date: str(o.date, localDate()),
    consistency_28d: num(o.consistency_28d),
    goal_completion_28d: num(o.goal_completion_28d),
    qualifying_days_7: num(o.qualifying_days_7),
    qualifying_days_28: num(o.qualifying_days_28),
    sessions_7: num(o.sessions_7),
    active_seconds_7: num(o.active_seconds_7),
    weekly_consistent: bool(o.weekly_consistent),
    days: days.map((d) => {
      const day = obj(d);
      return {
        date: str(day.date),
        qualifying: bool(day.qualifying),
        target_met: bool(day.target_met),
        ayahs_read: num(day.ayahs_read),
        seconds: num(day.seconds),
      };
    }),
  };
}

function parseGoalResponse(v: unknown): HabitGoalResponse {
  const o = obj(v);
  const goal = obj(o.goal);
  const pending = o.pending && typeof o.pending === 'object' ? obj(o.pending) : null;
  return {
    goal: {
      unit: str(goal.unit, 'ayahs') as HabitGoalResponse['goal']['unit'],
      amount: num(goal.amount, 1) || 1,
      fixed: bool(goal.fixed),
      max_daily_target: typeof goal.max_daily_target === 'number' ? goal.max_daily_target : null,
    },
    pending: pending
      ? {
          adjustment: str(pending.adjustment, 'none') as GoalAdjustment,
          recommendedAmount: num(pending.recommendedAmount, num(pending.recommended_amount, 1)),
          reason: str(pending.reason),
          autoApply: false,
          algo_version: typeof pending.algo_version === 'string' ? pending.algo_version : undefined,
        }
      : null,
  };
}

const invalidateHabits = (qc: ReturnType<typeof useQueryClient>, learnerId: string | null) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: HABIT_KEYS.dashboard(learnerId) }),
    qc.invalidateQueries({ queryKey: HABIT_KEYS.consistency(learnerId) }),
    qc.invalidateQueries({ queryKey: HABIT_KEYS.goal(learnerId) }),
    qc.invalidateQueries({ queryKey: ['reading-stats', learnerId] }),
  ]);

export const useHabitDashboard = (learnerId: string | null) =>
  useQuery<HabitDashboard>({
    queryKey: HABIT_KEYS.dashboard(learnerId),
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) =>
      parseHabitDashboard(await api(`/v1/learners/${learnerId}/habits/dashboard`, { signal })),
  });

export const useHabitConsistency = (learnerId: string | null) =>
  useQuery<HabitConsistency>({
    queryKey: HABIT_KEYS.consistency(learnerId),
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) =>
      parseHabitConsistency(await api(`/v1/learners/${learnerId}/habits/consistency`, { signal })),
  });

export const useHabitGoal = (learnerId: string | null) =>
  useQuery<HabitGoalResponse>({
    queryKey: HABIT_KEYS.goal(learnerId),
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) => parseGoalResponse(await api(`/v1/learners/${learnerId}/habits/goal`, { signal })),
  });

export interface SetHabitGoalInput {
  amount?: number;
  fixedGoal?: boolean;
  maxDailyTarget?: number | null;
  acceptAdjustment?: boolean;
}

export function useSetHabitGoal(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SetHabitGoalInput) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const body: Record<string, unknown> = {};
      if (input.amount != null) body.amount = input.amount;
      if (input.fixedGoal != null) body.fixed_goal = input.fixedGoal;
      if (input.maxDailyTarget !== undefined) body.max_daily_target = input.maxDailyTarget;
      if (input.acceptAdjustment !== undefined) body.accept_adjustment = input.acceptAdjustment;
      return parseGoalResponse(
        await api(`/v1/learners/${learnerId}/habits/goal`, { method: 'PATCH', body }),
      );
    },
    onSuccess: () => void invalidateHabits(qc, learnerId),
  });
}

export function useRecalculateHabitGoal(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      return parseHabitRecalculation(await api(`/v1/learners/${learnerId}/habits/recalculate`, { method: 'POST' }));
    },
    onSuccess: () => void invalidateHabits(qc, learnerId),
  });
}

/**
 * Logs a completed reading session to the habit engine. Uses a UUID request id so
 * retries (offline queue, double taps) are idempotent on the server.
 */
export function useLogReadingSession(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (session: ReadingSessionInput) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const path = `/v1/learners/${learnerId}/reading/sessions`;
      const body = {
        request_id: session.requestId,
        started_at: session.startedAt,
        ended_at: session.endedAt,
        start_surah: session.startSurah,
        start_ayah: session.startAyah,
        end_surah: session.endSurah,
        end_ayah: session.endAyah,
        ayahs_completed: session.ayahsCompleted,
        pages_completed: session.pagesCompleted,
        active_duration_seconds: session.activeDurationSeconds,
        reading_mode: session.readingMode,
      };
      const { result } = await writeOrQueue<LoggedSession>(
        { type: 'reading_session', path, method: 'POST', body, learnerId, requestId: session.requestId, occurredAtUtc: session.startedAt },
        () => api<LoggedSession>(path, { method: 'POST', body }),
        { id: session.requestId, date: session.startedAt.slice(0, 10), ayahs_completed: session.ayahsCompleted, created_at: session.startedAt },
      );
      return result;
    },
    onSuccess: () => void invalidateHabits(qc, learnerId),
  });
}

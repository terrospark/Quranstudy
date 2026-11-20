// QHVLE Phase 4: personalised daily plan (thin client — the server owns all algorithm
// logic and due dates; this module only parses and caches the plan response).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createRequestId, writeOrQueue } from '../sync/queue';
import { api } from './client';
import { localDate, LIVE_STALE_MS } from './queries';

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const int = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);

export interface PlanActivity {
  id: string;
  type: 'reading' | 'vocabulary_review' | 'new_vocabulary' | 'context_practice';
  referenceId: string | null;
  order: number;
  status: 'pending' | 'completed' | 'skipped';
  completedAt: string | null;
}

export interface DailyPlan {
  id: string;
  date: string;
  reading: { unit: 'ayahs' | 'pages' | 'minutes'; target: number; adjusted?: boolean; reason?: string | null };
  vocabulary: { dueReviews: number; newWords: number; contextExercises: number };
  estimatedDurationMinutes: number | null;
  algorithmVersion: string | null;
  status: string;
  activities: PlanActivity[];
}

export const PLAN_KEYS = {
  all: (learnerId: string | null) => ['daily-plan', learnerId] as const,
  today: (learnerId: string | null, date: string) => ['daily-plan', learnerId, date] as const,
};

function parseActivity(v: unknown): PlanActivity | null {
  if (!isObj(v)) return null;
  const type = str(v.type);
  if (!['reading', 'vocabulary_review', 'new_vocabulary', 'context_practice'].includes(type)) return null;
  const status = str(v.status, 'pending');
  return {
    id: str(v.id),
    type: type as PlanActivity['type'],
    referenceId: typeof v.reference_id === 'string' ? v.reference_id : null,
    order: int(v.activity_order),
    status: (['pending', 'completed', 'skipped'].includes(status) ? status : 'pending') as PlanActivity['status'],
    completedAt: typeof v.completed_at === 'string' ? v.completed_at : null,
  };
}

export function parseDailyPlan(json: unknown): DailyPlan | null {
  const plan = obj(obj(json).plan);
  if (!isObj(json) || Object.keys(plan).length === 0) return null;
  const reading = obj(plan.reading);
  const vocabulary = obj(plan.vocabulary);
  const activities = Array.isArray(plan.activities)
    ? plan.activities.map(parseActivity).filter((a): a is PlanActivity => a !== null)
    : [];
  return {
    id: str(plan.id),
    date: str(plan.date),
    reading: {
      unit: (['ayahs', 'pages', 'minutes'].includes(str(reading.unit)) ? reading.unit : 'ayahs') as DailyPlan['reading']['unit'],
      target: int(reading.target, 1),
      adjusted: typeof reading.adjusted === 'boolean' ? reading.adjusted : undefined,
      reason: typeof reading.reason === 'string' ? reading.reason : null,
    },
    vocabulary: {
      dueReviews: int(vocabulary.due_reviews),
      newWords: int(vocabulary.new_words),
      contextExercises: int(vocabulary.context_exercises),
    },
    estimatedDurationMinutes:
      typeof plan.estimated_duration_minutes === 'number' ? int(plan.estimated_duration_minutes) : null,
    algorithmVersion: typeof plan.algorithm_version === 'string' ? plan.algorithm_version : null,
    status: str(plan.status, 'active'),
    activities: activities.sort((a, b) => a.order - b.order),
  };
}

export function useTodayPlan(learnerId: string | null, date?: string) {
  const day = date ?? localDate();
  return useQuery<DailyPlan | null>({
    queryKey: PLAN_KEYS.today(learnerId, day),
    enabled: !!learnerId,
    staleTime: LIVE_STALE_MS,
    queryFn: async () => {
      const json = await api(`/v1/learners/${learnerId}/plans/today?date=${encodeURIComponent(day)}`);
      return parseDailyPlan(json);
    },
  });
}

export function useGeneratePlan(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation<DailyPlan | null, Error, { date?: string; force?: boolean }>({
    mutationFn: async ({ date, force }) => {
      const json = await api(`/v1/learners/${learnerId}/plans/generate`, {
        method: 'POST',
        body: { ...(date ? { date } : {}), force: !!force },
      });
      return parseDailyPlan(json);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: PLAN_KEYS.all(learnerId) });
      void qc.invalidateQueries({ queryKey: ['habits-dashboard', learnerId] });
      void qc.invalidateQueries({ queryKey: ['reviews-due', learnerId] });
    },
  });
}

export function useUpdatePlanActivity(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation<boolean, Error, { activityId: string; status: 'completed' | 'skipped' | 'pending' }>({
    mutationFn: async ({ activityId, status }) => {
      if (!learnerId) return false;
      const requestId = createRequestId();
      const path = `/v1/learners/${learnerId}/plans/activities/${activityId}`;
      const body = { status, request_id: requestId };
      const { result } = await writeOrQueue(
        { type: 'plan_activity', path, method: 'PATCH', body, learnerId, requestId },
        async () => {
          await api(path, { method: 'PATCH', body });
          return true;
        },
        true, // optimistic: the activity is already shown as done locally
      );
      return result;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: PLAN_KEYS.all(learnerId) });
    },
  });
}

export function usePlanHistory(learnerId: string | null, limit = 30) {
  return useQuery<DailyPlan[]>({
    queryKey: ['daily-plan-history', learnerId, limit],
    enabled: !!learnerId,
    staleTime: LIVE_STALE_MS,
    queryFn: async () => {
      const json = await api(`/v1/learners/${learnerId}/plans/history?limit=${limit}`);
      const plans = Array.isArray(obj(json).plans) ? (obj(json).plans as unknown[]) : [];
      return plans.map((p) => parseDailyPlan({ plan: p })).filter((p): p is DailyPlan => p !== null);
    },
  });
}

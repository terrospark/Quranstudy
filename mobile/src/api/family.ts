import { useTodayStore } from '../features/practice/today/todayStore';
import { useCallback } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { t } from '../i18n/store';
import { ApiError, api } from './client';
import { parseMe } from './parse';
import { LIVE_STALE_MS, localDate, useDailyPortion } from './queries';
import type {
  AgeBand,
  ConsentStatus,
  LearningGoal,
  ReadingLevel,
  DailyPortionUnit,
  MemorizeUnit,
  PortionWays,
} from './types';

export type Level = ReadingLevel;
export type Goal = LearningGoal;

const LEVELS = ['cannot_read', 'learning_letters', 'reads_slowly', 'reads_fluently', 'memorizing'] as const satisfies readonly Level[];
const GOALS = ['learn_to_read', 'understand', 'memorize', 'daily_reading'] as const satisfies readonly Goal[];

/** Labels by code, each read when it is shown, so a change of interface language reaches them. */
function labels<K extends string>(codes: readonly K[], text: (code: K) => string): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const code of codes) Object.defineProperty(out, code, { enumerable: true, get: () => text(code) });
  return out;
}

/** The only source of level and goal names. */
export const LEVEL_LABELS: Record<Level, string> = labels(LEVELS, (code) => t(`level.${code}`));
export const GOAL_LABELS: Record<Goal, string> = labels(GOALS, (code) => t(`goal.${code}`));

export interface NewChild {
  nickname: string;
  ageBand: Exclude<AgeBand, '18_plus'>;
  level: Level;
  goal: Goal;
}

export interface LearnerChanges {
  nickname?: string;
  level?: Level;
  goal?: Goal;
}

export interface DailyPortionInput {
  unit: DailyPortionUnit;
  amount: number;
  reminderTime: string | null;
  timezone: string;
  /** A verse key to start the portion from; left out, the server keeps the current start. */
  startPosition?: string;
  /** How the day is completed. Left out, the server keeps the stored way. */
  ways?: PortionWays;
  memorizeUnit?: MemorizeUnit;
  memorizeAmount?: number;
  /** A verse key to start memorizing from. */
  memorizeStartPosition?: string;
  /** Morning and evening adhkar count toward the day. Left out, the server keeps the stored choice. */
  includeAdhkar?: boolean;
}

export type DailyPortionDayStatus = 'done' | 'missed' | 'grace';
export interface DailyPortionDay {
  date: string;
  status: DailyPortionDayStatus;
}

const LEARNER_KEYS = ['daily-portion', 'daily-portion-history', 'hifz', 'hifz-due', 'hifz-summary', 'hifz-target', 'reading-stats', 'vocab-summary', 'vocab-words', 'quran-lock'];

type Json = Record<string, unknown>;
const noLearner = () => new ApiError(0, 'no_learner', 'Choose a learner first.');

export const useConsent = () =>
  useQuery<ConsentStatus>({
    queryKey: ['consent'],
    staleTime: LIVE_STALE_MS,
    queryFn: async ({ signal }) => {
      const body = await api<Json>('/v1/consent', { signal });
      const s = body?.status;
      return s === 'pending' || s === 'confirmed' || s === 'revoked' ? s : 'none';
    },
  });

/** Everything a profile change can affect: the profile list, consent and the learner's data. */
function useRefresh() {
  const qc = useQueryClient();
  return (learnerId?: string) => {
    void qc.invalidateQueries({ queryKey: ['me'] });
    void qc.invalidateQueries({ queryKey: ['consent'] });
    if (learnerId) {
      for (const k of LEARNER_KEYS) {
        void qc.invalidateQueries({ queryKey: [k, learnerId] });
      }
    }
  };
}

export function useRequestConsent() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: () => api('/v1/consent/request', { method: 'POST' }),
    onSuccess: () => refresh(),
  });
}

export interface NewProfile {
  /** 'parent' when the app is set up only for a child; otherwise the adult learns too. */
  role: 'learner' | 'parent';
  name: string;
  level: Level;
  goal: Goal;
}

/**
 * First sign-in: creates the Account (the holder attests they are 18+), then, unless they are only
 * setting up a child, their own adult Learner. Safe to retry: the account write is an upsert.
 */
export function useCreateProfile() {
  const qc = useQueryClient();
  return useMutation({
    /** Resolves to the new Learner's id, or null for a parent-only account. */
    mutationFn: async (p: NewProfile): Promise<string | null> => {
      await api('/v1/me', {
        method: 'POST',
        body: { role: p.role, adult_attested: true, display_name: p.name },
      });
      if (p.role !== 'parent') {
        await api('/v1/learners', {
          method: 'POST',
          body: { kind: 'self', nickname: p.name, age_band: '18_plus', level: p.level, goal: p.goal },
        });
      }
      // Load the new profile before the form navigates away: the tabs read the cached /v1/me and would
      // otherwise still see "no profile" and send the user straight back to setup.
      const me = parseMe(await api('/v1/me'));
      qc.setQueryData(['me'], me);
      void qc.invalidateQueries({ queryKey: ['consent'] });
      return p.role === 'parent' ? null : (me.learners[0]?.id ?? null);
    },
  });
}

/** Rejects with ApiError code 'consent_required' (403) while parental consent is not confirmed. */
export function useAddChild() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (c: NewChild) =>
      api('/v1/learners', {
        method: 'POST',
        body: {
          kind: 'child',
          nickname: c.nickname,
          age_band: c.ageBand,
          level: c.level,
          goal: c.goal,
        },
      }),
    onSuccess: () => refresh(),
  });
}

export function useUpdateLearner(id: string | null) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (changes: LearnerChanges) => {
      if (!id) throw noLearner();
      return api(`/v1/learners/${id}`, { method: 'PATCH', body: changes });
    },
    onSuccess: () => refresh(id ?? undefined),
  });
}

export function useRemoveLearner(id: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!id) throw noLearner();
      await api(`/v1/learners/${id}`, { method: 'DELETE' });
    },
    // Removed, not invalidated: refetching a deleted learner would 404.
    onSuccess: () => {
      if (id) removeLearnerQueries(qc, id);
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useSetDailyPortion(id: string | null) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (w: DailyPortionInput) => {
      if (!id) throw noLearner();
      return api(`/v1/learners/${id}/daily-portion`, {
        method: 'PUT',
        body: {
          unit: w.unit,
          amount: w.amount,
          reminder_time: w.reminderTime,
          timezone: w.timezone,
          ...(w.startPosition ? { start_position: w.startPosition } : {}),
          ...(w.ways ? { ways: w.ways } : {}),
          ...(w.memorizeUnit ? { memorize_unit: w.memorizeUnit } : {}),
          ...(w.memorizeAmount !== undefined ? { memorize_amount: w.memorizeAmount } : {}),
          ...(w.memorizeStartPosition ? { memorize_start_position: w.memorizeStartPosition } : {}),
          ...(w.includeAdhkar !== undefined ? { include_adhkar: w.includeAdhkar } : {}),
        },
      });
    },
    onSuccess: () => refresh(id ?? undefined),
  });
}

const shiftDays = (d: Date, n: number) => {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  return r;
};

/** Drops every cached query of one learner (used when the learner no longer exists). */
export function removeLearnerQueries(qc: QueryClient, learnerId: string) {
  for (const k of [...LEARNER_KEYS, 'child-devices', 'child-login']) qc.removeQueries({ queryKey: [k, learnerId] });
  // Saved on the phone for launch (persistCache), so they must go with the learner too.
  for (const k of ['journey', 'feed']) qc.removeQueries({ queryKey: ['teacher', k, learnerId] });
  useTodayStore.getState().forget(learnerId);
}

interface HistoryRow {
  date: string;
  amount: number;
  completed: boolean;
}

/** One learner's server rows for the last `days` days; shared by the history and the family week. */
/** The last `days` days up to today, by the phone's date. */
export const historyPath = (learnerId: string, days: number, today: Date = new Date()) =>
  `/v1/learners/${learnerId}/daily-portion/history?from=${localDate(shiftDays(today, -(days - 1)))}&to=${localDate(today)}`;

const historyQuery = (learnerId: string | null, days: number) => ({
  queryKey: ['daily-portion-history', learnerId, days],
  staleTime: LIVE_STALE_MS,
  enabled: !!learnerId,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<HistoryRow[]> => {
    const body = await api<Json>(historyPath(learnerId!, days), { signal });
    const rows = Array.isArray(body?.days) ? (body.days as Json[]) : [];
    return rows
      .filter((r) => typeof r?.date === 'string')
      .map((r) => ({
        date: r.date as string,
        amount: typeof r.amount_done === 'number' && r.amount_done > 0 ? r.amount_done : 0,
        completed: r.completed === true,
      }));
  },
});

/**
 * The last `days` days ending today, oldest first. Days the server has no row
 * for are 'missed'; an unfinished day is 'grace' when the streak's grace day fell on it.
 * Grace is derived from the live daily portion query, so it follows that query without a refetch.
 */
export function useDailyPortionHistory(learnerId: string | null, days = 14) {
  const graceOn = useDailyPortion(learnerId).data?.streak?.graceUsedOn ?? null;
  const select = useCallback(
    (rows: HistoryRow[]): DailyPortionDay[] => {
      const done = new Set(rows.filter((r) => r.completed).map((r) => r.date));
      const today = new Date();
      return Array.from({ length: days }, (_, i) => {
        const date = localDate(shiftDays(today, i - (days - 1)));
        const status: DailyPortionDayStatus = done.has(date)
          ? 'done'
          : date === graceOn
            ? 'grace'
            : 'missed';
        return { date, status };
      });
    },
    [days, graceOn],
  );
  return useQuery({ ...historyQuery(learnerId, days), select });
}

const WEEK = 7;

/** The week Today's tiles count, the same query useFamilyWeek reads. */
export const weekHistoryQuery = (learnerId: string | null) => historyQuery(learnerId, WEEK);
export const weekHistoryPath = (learnerId: string) => historyPath(learnerId, WEEK);

/**
 * Each learner's amount read over the last 7 days, by id (in that learner's own unit).
 * Shares its cache with `useDailyPortionHistory(id, 7)`. `data` is undefined until every learner has loaded.
 */
export function useFamilyWeek(learnerIds: string[]) {
  return useQueries({
    queries: learnerIds.map((id) => historyQuery(id, WEEK)),
    combine: (results) => ({
      data: results.every((r) => r.data)
        ? Object.fromEntries(
            results.map((r, i) => [learnerIds[i], r.data!.reduce((sum, row) => sum + row.amount, 0)]),
          )
        : undefined,
      refetch: () => Promise.all(results.map((r) => r.refetch())),
    }),
  });
}

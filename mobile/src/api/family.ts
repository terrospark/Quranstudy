import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { LIVE_STALE_MS, localDate, useWird } from './queries';
import type {
  AgeBand,
  ConsentStatus,
  LearningGoal,
  ReadingLevel,
  WirdUnit,
} from './types';

export type Level = ReadingLevel;
export type Goal = LearningGoal;

export const LEVEL_LABELS: Record<Level, string> = {
  cannot_read: 'Starting out',
  learning_letters: 'Learning letters',
  reads_slowly: 'Reading slowly',
  reads_fluently: 'Reading fluently',
  memorizing: 'Memorizing',
};

export const GOAL_LABELS: Record<Goal, string> = {
  learn_to_read: 'Learn to read',
  understand: 'Understand',
  memorize: 'Memorize',
  daily_reading: 'Daily reading',
};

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

export interface WirdInput {
  unit: WirdUnit;
  amount: number;
  reminderTime: string | null;
  timezone: string;
}

export type WirdDayStatus = 'done' | 'missed' | 'grace';
export interface WirdDay {
  date: string;
  status: WirdDayStatus;
}

const LEARNER_KEYS = ['wird', 'wird-history', 'hifz', 'hifz-due', 'hifz-summary', 'hifz-target'];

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

export function useSetWird(id: string | null) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (w: WirdInput) => {
      if (!id) throw noLearner();
      return api(`/v1/learners/${id}/wird`, {
        method: 'PUT',
        body: {
          unit: w.unit,
          amount: w.amount,
          reminder_time: w.reminderTime,
          timezone: w.timezone,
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
  for (const k of LEARNER_KEYS) qc.removeQueries({ queryKey: [k, learnerId] });
}

/**
 * The last `days` days ending today, oldest first. Days the server has no row
 * for are 'missed'; an unfinished day is 'grace' when the streak's grace day fell on it.
 * Grace is derived from the live wird query, so it follows that query without a refetch.
 */
export function useWirdHistory(learnerId: string | null, days = 14) {
  const graceOn = useWird(learnerId).data?.streak?.graceUsedOn ?? null;
  const select = useCallback(
    (done: Set<string>): WirdDay[] => {
      const today = new Date();
      return Array.from({ length: days }, (_, i) => {
        const date = localDate(shiftDays(today, i - (days - 1)));
        const status: WirdDayStatus = done.has(date)
          ? 'done'
          : date === graceOn
            ? 'grace'
            : 'missed';
        return { date, status };
      });
    },
    [days, graceOn],
  );
  return useQuery<Set<string>, Error, WirdDay[]>({
    queryKey: ['wird-history', learnerId, days],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) => {
      const today = new Date();
      const from = localDate(shiftDays(today, -(days - 1)));
      const to = localDate(today);
      const body = await api<Json>(
        `/v1/learners/${learnerId}/wird/history?from=${from}&to=${to}`,
        { signal },
      );
      const rows = Array.isArray(body?.days) ? (body.days as Json[]) : [];
      return new Set(
        rows.filter((r) => typeof r?.date === 'string' && r.completed === true).map((r) => r.date as string),
      );
    },
    select,
  });
}

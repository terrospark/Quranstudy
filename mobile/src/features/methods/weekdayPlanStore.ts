import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { localDate } from '../../api/dates';
import { METHOD_SIZE } from './methods';
import { splitIntoPortions, todaysPortion, type Weekday, type WeekdayPlan } from './weekdayPlan';

interface PlanEntry {
  plan: WeekdayPlan;
  /** Portion indexes already done. */
  finished: number[];
  /** Local date the last portion was finished, so the UI can say today's are done. */
  lastFinishedOn?: string;
}

interface PlanState {
  byLearner: Record<string, PlanEntry | undefined>;
  /**
   * Replaces the learner's plan. Progress is carried by ayat: a new portion counts as finished when
   * every one of its ayat was in a finished portion of the old plan. Another surah starts over.
   */
  setPlan: (learnerId: string, plan: WeekdayPlan) => void;
  /** Idempotent; does nothing when the learner has no plan. */
  finishPortion: (learnerId: string, index: number) => void;
  clearPlan: (learnerId: string) => void;
}

/** Al-Baqarah, the longest surah. */
const MAX_SURAH_AYAT = 286;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A saved entry rebuilt field by field, or null when it is not a usable plan. */
function cleanEntry(raw: unknown): PlanEntry | null {
  if (!isObject(raw) || !isObject(raw.plan)) return null;
  const p = raw.plan;
  if (!isNum(p.chapter) || !isNum(p.from) || !isNum(p.to) || !isNum(p.perDay)) return null;
  const whole = (n: number) => Number.isInteger(n);
  if (![p.chapter, p.from, p.to, p.perDay].every(whole)) return null;
  if (p.chapter < 1 || p.chapter > 114 || p.from < 1 || p.to < p.from || p.to > MAX_SURAH_AYAT || p.perDay < 1) return null;
  if (typeof p.startOn !== 'string' || !Array.isArray(p.weekdays)) return null;
  if (typeof p.method !== 'string' || !Object.prototype.hasOwnProperty.call(METHOD_SIZE, p.method)) return null;
  const plan: WeekdayPlan = {
    chapter: p.chapter,
    from: p.from,
    to: p.to,
    perDay: p.perDay,
    startOn: p.startOn,
    method: p.method as WeekdayPlan['method'],
    weekdays: p.weekdays.filter((d): d is Weekday => Number.isInteger(d) && d >= 0 && d <= 6),
  };
  const finished = Array.isArray(raw.finished)
    ? raw.finished.filter((i): i is number => Number.isInteger(i) && i >= 0)
    : [];
  const entry: PlanEntry = { plan, finished };
  if (typeof raw.lastFinishedOn === 'string') entry.lastFinishedOn = raw.lastFinishedOn;
  return entry;
}

/** Drops anything in saved data that is not a usable entry, so damaged storage cannot crash the app. */
export function cleanSavedPlans(saved: unknown): Record<string, PlanEntry> {
  const raw = isObject(saved) && isObject(saved.byLearner) ? saved.byLearner : {};
  const byLearner: Record<string, PlanEntry> = {};
  for (const [id, value] of Object.entries(raw)) {
    const entry = cleanEntry(value);
    if (entry) byLearner[id] = entry;
  }
  return byLearner;
}

/** The new plan's entry, keeping what the old plan had finished (by ayat) and when. */
function carryProgress(old: PlanEntry | undefined, plan: WeekdayPlan): PlanEntry {
  if (!old || old.plan.chapter !== plan.chapter) return { plan, finished: [] };
  const done = new Set(
    splitIntoPortions(old.plan)
      .filter((p) => old.finished.includes(p.index))
      .flatMap((p) => p.verseKeys),
  );
  const finished = splitIntoPortions(plan)
    .filter((p) => p.verseKeys.every((k) => done.has(k)))
    .map((p) => p.index);
  const entry: PlanEntry = { plan, finished };
  if (old.lastFinishedOn !== undefined) entry.lastFinishedOn = old.lastFinishedOn;
  return entry;
}

/** One weekday plan per learner; it survives a restart. */
export const useWeekdayPlan = create<PlanState>()(
  persist(
    (set) => ({
      byLearner: {},
      setPlan: (learnerId, plan) =>
        set((s) => ({ byLearner: { ...s.byLearner, [learnerId]: carryProgress(s.byLearner[learnerId], plan) } })),
      finishPortion: (learnerId, index) =>
        set((s) => {
          const entry = s.byLearner[learnerId];
          if (!entry || !Number.isInteger(index) || index < 0) return s;
          const finished = entry.finished.includes(index) ? entry.finished : [...entry.finished, index];
          return { byLearner: { ...s.byLearner, [learnerId]: { ...entry, finished, lastFinishedOn: localDate() } } };
        }),
      clearPlan: (learnerId) =>
        set((s) => {
          const { [learnerId]: _gone, ...rest } = s.byLearner;
          return { byLearner: rest };
        }),
    }),
    {
      name: 'jariya.weekdayPlan',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ byLearner: s.byLearner }),
      merge: (persisted, current) => ({ ...current, byLearner: cleanSavedPlans(persisted) }),
    },
  ),
);

/** Today's portion of the learner's plan; null without a learner or a plan. */
export function useTodaysPortion(
  learnerId: string | null,
  today: string = localDate(),
): ReturnType<typeof todaysPortion> | null {
  const entry = useWeekdayPlan((s) => (learnerId ? s.byLearner[learnerId] : undefined));
  return useMemo(
    () => (entry ? todaysPortion(entry.plan, new Set(entry.finished), today) : null),
    [entry, today],
  );
}

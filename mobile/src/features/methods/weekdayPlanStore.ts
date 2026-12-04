import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { localDate } from '../../api/dates';
import { todaysPortion, type WeekdayPlan } from './weekdayPlan';

interface PlanEntry {
  plan: WeekdayPlan;
  /** Portion indexes already done. */
  finished: number[];
  /** Local date the last portion was finished, so the UI can say today's are done. */
  lastFinishedOn?: string;
}

interface PlanState {
  byLearner: Record<string, PlanEntry | undefined>;
  /** Replaces the learner's plan and clears what was finished. */
  setPlan: (learnerId: string, plan: WeekdayPlan) => void;
  /** Idempotent; does nothing when the learner has no plan. */
  finishPortion: (learnerId: string, index: number) => void;
  clearPlan: (learnerId: string) => void;
}

/** One weekday plan per learner; it survives a restart. */
export const useWeekdayPlan = create<PlanState>()(
  persist(
    (set) => ({
      byLearner: {},
      setPlan: (learnerId, plan) =>
        set((s) => ({ byLearner: { ...s.byLearner, [learnerId]: { plan, finished: [] } } })),
      finishPortion: (learnerId, index) =>
        set((s) => {
          const entry = s.byLearner[learnerId];
          if (!entry) return s;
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

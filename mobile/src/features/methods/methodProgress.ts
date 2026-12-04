import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { localDate } from '../../api/dates';
import type { MethodId } from './methods';

export interface MethodProgress {
  method: MethodId;
  portionKey: string;
  /** Index into the method's steps (a step's stage id is not unique, so never key on it). */
  step: number;
  count: number;
  updatedOn: string;
}

/** Identifies a portion by its first and last verse keys. */
export function portionKey(verseKeys: readonly string[]): string {
  return `${verseKeys[0]}-${verseKeys[verseKeys.length - 1]}`;
}

interface MethodProgressState {
  byLearner: Record<string, MethodProgress | undefined>;
  /** Where the learner stopped; 0,0 when the saved method or portion differs. */
  resume: (learnerId: string, method: MethodId, portionKey: string) => { step: number; count: number };
  setCount: (learnerId: string, method: MethodId, portionKey: string, step: number, count: number) => void;
  finish: (learnerId: string) => void;
}

/** One in-progress method per learner; it survives a restart so a portion can be picked up again. */
export const useMethodProgress = create<MethodProgressState>()(
  persist(
    (set, get) => ({
      byLearner: {},
      resume: (learnerId, method, key) => {
        const p = get().byLearner[learnerId];
        return p && p.method === method && p.portionKey === key ? { step: p.step, count: p.count } : { step: 0, count: 0 };
      },
      setCount: (learnerId, method, key, step, count) =>
        set((s) => ({
          byLearner: { ...s.byLearner, [learnerId]: { method, portionKey: key, step, count, updatedOn: localDate() } },
        })),
      finish: (learnerId) =>
        set((s) => {
          const { [learnerId]: _gone, ...rest } = s.byLearner;
          return { byLearner: rest };
        }),
    }),
    {
      name: 'jariya.methods',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ byLearner: s.byLearner }),
    },
  ),
);

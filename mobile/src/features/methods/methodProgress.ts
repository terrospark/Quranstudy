import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { localDate } from '../../api/dates';
import { METHOD_SIZE, type MethodId } from './methods';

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

/** Generous bounds: no method has more steps or repeats than this, so a larger saved number is damage. */
const MAX_SAVED_STEP = 100;
const MAX_SAVED_COUNT = 1000;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keeps only saved entries of the right shape, so damaged storage cannot crash the app. */
export function cleanSavedProgress(saved: unknown): Record<string, MethodProgress> {
  const raw = isObject(saved) && isObject(saved.byLearner) ? saved.byLearner : {};
  const byLearner: Record<string, MethodProgress> = {};
  for (const [id, p] of Object.entries(raw)) {
    if (!isObject(p)) continue;
    const { method, portionKey: key, step, count, updatedOn } = p;
    if (typeof method !== 'string' || !Object.prototype.hasOwnProperty.call(METHOD_SIZE, method)) continue;
    if (typeof key !== 'string' || typeof updatedOn !== 'string') continue;
    if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > MAX_SAVED_STEP) continue;
    if (!Number.isInteger(count) || (count as number) < 0 || (count as number) > MAX_SAVED_COUNT) continue;
    byLearner[id] = { method: method as MethodId, portionKey: key, step: step as number, count: count as number, updatedOn };
  }
  return byLearner;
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
      merge: (persisted, current) => ({ ...current, byLearner: cleanSavedProgress(persisted) }),
    },
  ),
);

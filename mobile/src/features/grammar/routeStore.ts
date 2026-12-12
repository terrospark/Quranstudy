import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * The Madinah Route's progress on this phone, per Learner (ADR 0015): the chapters marked done,
 * in the order done. Kept apart from Look closer's store so neither needs a migration.
 */
interface RouteState {
  done: Record<string, string[]>;
  markDone: (learnerId: string, waypointId: string) => void;
}

export const useRoute = create<RouteState>()(
  persist(
    (set) => ({
      done: {},
      markDone: (learnerId, waypointId) =>
        set((s) => {
          const mine = s.done[learnerId] ?? [];
          if (mine.includes(waypointId)) return s;
          return { done: { ...s.done, [learnerId]: [...mine, waypointId] } };
        }),
    }),
    { name: 'jariya-grammar-route', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

const NONE: string[] = [];
export const useDone = (learnerId: string | null) => useRoute((s) => (learnerId ? (s.done[learnerId] ?? NONE) : NONE));

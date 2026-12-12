import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * The Madinah Route's progress on this phone, per Learner (ADR 0013): the Stops found along the
 * route, in the order found. Kept apart from Look closer's store so neither needs a migration.
 */
interface RouteState {
  found: Record<string, string[]>;
  markFound: (learnerId: string, stopId: string) => void;
}

export const useRoute = create<RouteState>()(
  persist(
    (set) => ({
      found: {},
      markFound: (learnerId, stopId) =>
        set((s) => {
          const mine = s.found[learnerId] ?? [];
          if (mine.includes(stopId)) return s;
          return { found: { ...s.found, [learnerId]: [...mine, stopId] } };
        }),
    }),
    { name: 'jariya-grammar-route', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

const NONE: string[] = [];
export const useFound = (learnerId: string | null) => useRoute((s) => (learnerId ? (s.found[learnerId] ?? NONE) : NONE));

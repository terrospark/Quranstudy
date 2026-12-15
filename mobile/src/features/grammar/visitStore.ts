import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * What a Learner keeps from Look closer, on this phone, per Learner:
 * - `graded`: the day each bank item was last sent to Review. An item is graded at most once a
 *   day, so meeting it again (in a lesson, then in Grammar, or after leaving and coming back) never
 *   moves its card twice.
 * - `pinned`: the labels kept in the Learner's Catalogue, in the order they were kept.
 */
interface VisitState {
  graded: Record<string, string>;
  pinned: Record<string, string[]>;
  markGraded: (learnerId: string, itemId: string, day: string) => void;
  togglePin: (learnerId: string, stopId: string) => void;
}

const key = (learnerId: string, itemId: string) => `${learnerId}:${itemId}`;

export const useVisits = create<VisitState>()(
  persist(
    (set) => ({
      graded: {},
      pinned: {},
      markGraded: (learnerId, itemId, day) =>
        set((s) => {
          // Keep only today's records: older days no longer guard anything.
          const graded: Record<string, string> = {};
          for (const [k, d] of Object.entries(s.graded)) if (d === day) graded[k] = d;
          graded[key(learnerId, itemId)] = day;
          return { graded };
        }),
      togglePin: (learnerId, stopId) =>
        set((s) => {
          const mine = s.pinned[learnerId] ?? [];
          const next = mine.includes(stopId) ? mine.filter((id) => id !== stopId) : [...mine, stopId];
          return { pinned: { ...s.pinned, [learnerId]: next } };
        }),
    }),
    { name: 'jariya-grammar-visits', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

export const gradedToday = (graded: Record<string, string>, learnerId: string, itemId: string, day: string) =>
  graded[key(learnerId, itemId)] === day;

const NO_PINS: string[] = [];
export const usePinned = (learnerId: string | null) =>
  useVisits((s) => (learnerId ? (s.pinned[learnerId] ?? NO_PINS) : NO_PINS));

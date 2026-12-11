import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface Store {
  /** Per Learner, the ayat already shown being dyed, so each one rises into the page only once. */
  seen: Record<string, string[]>;
  markSeen: (learnerId: string, verseKeys: readonly string[]) => void;
}

export const useDyeSeen = create<Store>()(
  persist(
    (set) => ({
      seen: {},
      markSeen: (learnerId, verseKeys) =>
        set((s) => {
          const had = new Set(s.seen[learnerId] ?? []);
          if (verseKeys.every((k) => had.has(k))) return s;
          for (const k of verseKeys) had.add(k);
          return { seen: { ...s.seen, [learnerId]: [...had].sort() } };
        }),
    }),
    { name: 'jariya.fatihahDyeSeen', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Done ayat this Learner has not yet watched being dyed. */
export function freshAyahs(done: readonly string[], seen: readonly string[] | undefined): Set<string> {
  const had = new Set(seen ?? []);
  return new Set(done.filter((k) => !had.has(k)));
}

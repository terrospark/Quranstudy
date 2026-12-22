import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { localDate } from '../../api/dates';
import type { FatihahJourney } from '../../api/teacher';

/** What the Learner said, and on which day (YYYY-MM-DD, the phone's own day). */
export interface HeardAnswer {
  day: string;
  heard: boolean;
}

interface Store {
  /**
   * Per Learner, the latest answer only. It stays on this phone: no history is kept, nothing is
   * counted and nothing is sent, because a person's prayer is not the app's to measure (ADR 0029).
   */
  last: Record<string, HeardAnswer>;
  answer: (learnerId: string, day: string, heard: boolean) => void;
}

export const useHeardInSalah = create<Store>()(
  persist(
    (set) => ({
      last: {},
      answer: (learnerId, day, heard) => set((s) => ({ last: { ...s.last, [learnerId]: { day, heard } } })),
    }),
    { name: 'jariya.heardInSalah', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** A whole number for a calendar day, so that the next day is always the next number. */
const dayNumber = (day: string): number => {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

/**
 * The ayah to ask about on a day: one the Learner finished on an earlier day, so there has been a
 * prayer to hear it in. They take turns, and the choice holds still all day even when a lesson is
 * finished meanwhile. Null when there is none yet.
 */
export function ayahToListenFor(journey: FatihahJourney | undefined, day: string): string | null {
  const ayahs = [...(journey?.ayahs ?? []), ...(journey?.surahs ?? []).flatMap((s) => s.ayahs)];
  const known = ayahs.filter(
    (a) => a.state === 'done' && a.completedAt !== null && localDate(new Date(a.completedAt)) < day,
  );
  return known[dayNumber(day) % known.length]?.verseKey ?? null;
}

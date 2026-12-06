import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ReciteMark } from './reciteMarks';

/** Today's finished recitation of a passage, kept so the Memorize tab can show its thread. */
export interface RecitedToday {
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** `chapter:from-to`, so a different passage tomorrow starts blank. */
  passageId: string;
  marks: ReciteMark[];
  /** Words in the passage, to place the marks along the thread. */
  total: number;
  /** Where each ayah starts in the passage (word indices), for the thread's beads. */
  ayahStarts: number[];
}

export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const passageIdOf = (p: { chapter: number; from: number; to: number }) => `${p.chapter}:${p.from}-${p.to}`;

interface RecitedTodayState {
  last: RecitedToday | null;
  save: (entry: Omit<RecitedToday, 'date'>, now?: Date) => void;
}

export const useRecitedToday = create<RecitedTodayState>()(
  persist(
    (set) => ({
      last: null,
      save: (entry, now) => set({ last: { ...entry, date: localDay(now) } }),
    }),
    { name: 'jariya-recited-today', storage: createJSONStorage(() => AsyncStorage), partialize: (s) => ({ last: s.last }) },
  ),
);

/** The saved recitation of this passage if it was today, else null. */
export function recitedTodayFor(
  last: RecitedToday | null,
  passage: { chapter: number; from: number; to: number } | null,
  now = new Date(),
): RecitedToday | null {
  if (!last || !passage) return null;
  return last.date === localDay(now) && last.passageId === passageIdOf(passage) ? last : null;
}

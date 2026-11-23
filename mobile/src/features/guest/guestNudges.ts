import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** The two gentle invitations a guest ever sees. Each shows once and is never repeated. */
export type NudgeKind = 'bookmark' | 'days';

/** Distinct days of reading before the first invitation. */
export const NUDGE_READING_DAYS = 3;

interface NudgeState {
  /** Calendar days (YYYY-MM-DD) the reader was opened. */
  readDays: string[];
  bookmarkSaved: boolean;
  shown: Partial<Record<NudgeKind, true>>;
  noteReadingDay: (day: string) => void;
  noteBookmark: () => void;
  dismiss: (kind: NudgeKind) => void;
}

export const useGuestNudges = create<NudgeState>()(
  persist(
    (set) => ({
      readDays: [],
      bookmarkSaved: false,
      shown: {},
      noteReadingDay: (day) =>
        set((s) => (s.readDays.includes(day) ? s : { readDays: [...s.readDays, day].slice(-30) })),
      noteBookmark: () => set((s) => (s.bookmarkSaved ? s : { bookmarkSaved: true })),
      dismiss: (kind) => set((s) => ({ shown: { ...s.shown, [kind]: true } })),
    }),
    {
      name: 'jariya.guest-nudges',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

/** Which invitation is due, if any. The first bookmark comes before the days of reading. */
export function dueNudge(s: Pick<NudgeState, 'readDays' | 'bookmarkSaved' | 'shown'>): NudgeKind | null {
  if (s.bookmarkSaved && !s.shown.bookmark) return 'bookmark';
  if (s.readDays.length >= NUDGE_READING_DAYS && !s.shown.days) return 'days';
  return null;
}

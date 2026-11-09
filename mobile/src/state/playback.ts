import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type PlaybackPrefs = { repeatAyah: 1 | 2 | 3 | 5; repeatRange: 1 | 2 | 3; rate: 0.75 | 1 | 1.25 | 1.5 };

export const DEFAULT_PREFS: Readonly<PlaybackPrefs> = Object.freeze({ repeatAyah: 1, repeatRange: 1, rate: 1 });

interface PlaybackState {
  /** Per learner id. */
  prefs: Record<string, PlaybackPrefs>;
  /** The stored object or DEFAULT_PREFS, so it is stable enough to use as a selector. */
  prefsFor: (learnerId: string | null) => PlaybackPrefs;
  setPrefs: (learnerId: string, partial: Partial<PlaybackPrefs>) => void;
}

/** Repeat and speed choices, per learner, surviving a restart. */
export const usePlayback = create<PlaybackState>()(
  persist(
    (set, get) => ({
      prefs: {},
      prefsFor: (learnerId) => (learnerId ? get().prefs[learnerId] : undefined) ?? DEFAULT_PREFS,
      setPrefs: (learnerId, partial) =>
        set((s) => ({ prefs: { ...s.prefs, [learnerId]: { ...DEFAULT_PREFS, ...s.prefs[learnerId], ...partial } } })),
    }),
    {
      name: 'jariya.playback',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ prefs: s.prefs }),
    },
  ),
);

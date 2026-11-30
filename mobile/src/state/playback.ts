import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type PlaybackPrefs = { repeatAyah: 1 | 2 | 3 | 5; repeatRange: 1 | 2 | 3; /** 0.5 to 2 in steps of 0.25. */ rate: number;
  /** Speak the English translation after each ayah's last recitation. */
  translationAudio: boolean;
  /** Continue automatically to the next surah when a full-surah recitation finishes. */
  autoAdvance?: boolean;
};

/** A saved speed that is not one of the steps (or not a number) plays at normal speed. */
const validRate = (r: unknown): number =>
  typeof r === 'number' && Number.isFinite(r) && r >= 0.5 && r <= 2 && Number.isInteger(r * 4) ? r : 1;

export const DEFAULT_PREFS: Readonly<PlaybackPrefs> = Object.freeze({ repeatAyah: 1, repeatRange: 1, rate: 1, translationAudio: false, autoAdvance: false });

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
      merge: (persisted, current) => {
        const saved = (persisted as { prefs?: Record<string, PlaybackPrefs> } | undefined)?.prefs ?? {};
        const prefs: Record<string, PlaybackPrefs> = {};
        for (const [id, p] of Object.entries(saved)) prefs[id] = { ...DEFAULT_PREFS, ...p, rate: validRate(p?.rate), translationAudio: p?.translationAudio === true, autoAdvance: p?.autoAdvance === true };
        return { ...current, prefs };
      },
    },
  ),
);

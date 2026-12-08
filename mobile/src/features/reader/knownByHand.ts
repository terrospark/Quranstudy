import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { toggleIn } from './userHighlights';

interface KnownByHand {
  /** Lemmas the reader has said they already know. */
  lemmas: string[];
  toggle: (lemma: string) => void;
}

/**
 * Words the reader marked "I know this word" by hand. Kept on this device only:
 * it changes how the page marks words, not the practice schedule on the server.
 */
export const useKnownByHand = create<KnownByHand>()(
  persist(
    (set) => ({
      lemmas: [],
      toggle: (lemma) => set((s) => (lemma ? { lemmas: toggleIn(s.lemmas, lemma) } : s)),
    }),
    {
      name: 'jariya.known-by-hand',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ lemmas: s.lemmas }),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<KnownByHand> | null)?.lemmas;
        return { ...current, lemmas: Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [] };
      },
    },
  ),
);

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** `list` with `key` added, or removed if it is already there. Never mutates. */
export function toggleIn(list: readonly string[], key: string): string[] {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

interface UserHighlights {
  /** Word locations, "chapter:verse:position". */
  words: string[];
  /** Ayah keys, "chapter:verse". */
  ayahs: string[];
  toggleWord: (location: string) => void;
  toggleAyah: (verseKey: string) => void;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** The words and ayahs the reader has marked by hand. Kept on this device only. */
export const useUserHighlights = create<UserHighlights>()(
  persist(
    (set) => ({
      words: [],
      ayahs: [],
      toggleWord: (location) => set((s) => ({ words: toggleIn(s.words, location) })),
      toggleAyah: (verseKey) => set((s) => ({ ayahs: toggleIn(s.ayahs, verseKey) })),
    }),
    {
      name: 'jariya.highlights',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ words: s.words, ayahs: s.ayahs }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<UserHighlights>;
        return { ...current, words: strings(saved.words), ayahs: strings(saved.ayahs) };
      },
    },
  ),
);

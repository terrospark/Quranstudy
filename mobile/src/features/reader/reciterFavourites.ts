import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface ReciterFavourites {
  /** Person keys (`ReciterPerson.key`), so a favourite covers every recording of that reciter. */
  keys: string[];
  toggle: (key: string) => void;
}

/** The reciters a person has marked with the heart; kept on the device. */
export const useReciterFavourites = create<ReciterFavourites>()(
  persist(
    (set) => ({
      keys: [],
      toggle: (key) =>
        set((s) => ({ keys: s.keys.includes(key) ? s.keys.filter((k) => k !== key) : [...s.keys, key] })),
    }),
    {
      name: 'jariya.reciter-favourites',
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<ReciterFavourites> | null)?.keys;
        return { ...current, keys: Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : [] };
      },
    },
  ),
);

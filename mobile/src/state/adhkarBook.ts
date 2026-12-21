import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** How the book's list of chapters is laid out: on shelves by moment of life, or one list in the book's own order. */
export type BookArrangement = 'moment' | 'order';

interface AdhkarBookState {
  arrangement: BookArrangement;
  setArrangement: (arrangement: BookArrangement) => void;
}

const isArrangement = (v: unknown): v is BookArrangement => v === 'moment' || v === 'order';

/** The Learner's choice of arrangement, kept on the device. By moment until they choose otherwise. */
export const useAdhkarBook = create<AdhkarBookState>()(
  persist(
    (set) => ({
      arrangement: 'moment',
      setArrangement: (arrangement) => set({ arrangement }),
    }),
    {
      name: 'jariya.adhkarBook',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      // Storage is untrusted: keep only a known arrangement.
      merge: (persisted, current) => {
        const stored = (persisted as { arrangement?: unknown } | null | undefined)?.arrangement;
        return { ...current, arrangement: isArrangement(stored) ? stored : current.arrangement };
      },
    },
  ),
);

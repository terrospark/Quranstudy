import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type PracticeSide = 'words' | 'grammar';

interface PracticeSideState {
  side: PracticeSide;
  setSide: (side: PracticeSide) => void;
}

/** Which half of the Practice tab (Words or Grammar) the learner last looked at. */
export const usePracticeSide = create<PracticeSideState>()(
  persist(
    (set) => ({
      side: 'words',
      setSide: (side) => set({ side }),
    }),
    { name: 'jariya.practiceSide', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

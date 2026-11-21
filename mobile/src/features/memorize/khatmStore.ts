import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface KhatmState {
  readPages: number[];
  memorizedPages: number[];
  markPageRead: (page: number) => void;
  markPageMemorized: (page: number) => void;
  clearKhatm: () => void;
}

export const useKhatmStore = create<KhatmState>()(
  persist(
    (set) => ({
      readPages: [],
      memorizedPages: [],
      markPageRead: (page: number) =>
        set((s) => (s.readPages.includes(page) ? s : { ...s, readPages: [...s.readPages, page] })),
      markPageMemorized: (page: number) =>
        set((s) => (s.memorizedPages.includes(page) ? s : { ...s, memorizedPages: [...s.memorizedPages, page] })),
      clearKhatm: () => set({ readPages: [], memorizedPages: [] }),
    }),
    {
      name: 'jariya.khatmProgress',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ readPages: s.readPages, memorizedPages: s.memorizedPages }),
    },
  ),
);

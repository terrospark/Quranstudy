import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type TipId = 'reader' | 'tafsir' | 'practice';

interface TipsState {
  seen: TipId[];
  markSeen: (id: TipId) => void;
  reset: () => void;
}

export const useTips = create<TipsState>()(
  persist(
    (set) => ({
      seen: [],
      markSeen: (id) => set((state) => ({ seen: state.seen.includes(id) ? state.seen : [...state.seen, id] })),
      reset: () => set({ seen: [] }),
    }),
    { name: 'jariya.tips', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

export function markTipSeen(id: TipId): void {
  useTips.getState().markSeen(id);
}

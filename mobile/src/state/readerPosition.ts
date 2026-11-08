import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface ReaderPositionState {
  lastReaderPath: string | null;
  set: (path: string) => void;
}

export const useReaderPosition = create<ReaderPositionState>()(
  persist(
    (set) => ({ lastReaderPath: null, set: (path) => set({ lastReaderPath: path }) }),
    {
      name: 'jariya.readerPos',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ lastReaderPath: s.lastReaderPath }),
    },
  ),
);

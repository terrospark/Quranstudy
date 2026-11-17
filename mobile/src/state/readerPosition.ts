import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface ReaderPositionState {
  lastReaderPath: string | null;
  set: (path: string) => void;
}

export const useReaderPosition = create<ReaderPositionState>()(
  persist(
    (set) => ({
      lastReaderPath: null,
      set: (path) => set({ lastReaderPath: path }),
    }),
    {
      name: 'jariya.readerPos',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ lastReaderPath: s.lastReaderPath }),
      merge: mergeReaderPosition,
    },
  ),
);

export function mergeReaderPosition(persisted: unknown, current: ReaderPositionState): ReaderPositionState {
  const saved = (persisted ?? {}) as Partial<ReaderPositionState>;
  return {
    ...current,
    lastReaderPath: typeof saved.lastReaderPath === 'string' ? saved.lastReaderPath : null,
  };
}

/** How many readers are mounted per chapter (not persisted). */
const mountedReaders = new Map<number, number>();

/** A reader for `chapter` is on screen and saves its own position. Returns the unmount. */
export function markReaderMounted(chapter: number): () => void {
  mountedReaders.set(chapter, (mountedReaders.get(chapter) ?? 0) + 1);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const n = (mountedReaders.get(chapter) ?? 1) - 1;
    if (n > 0) mountedReaders.set(chapter, n);
    else mountedReaders.delete(chapter);
  };
}

export function isReaderMounted(chapter: number): boolean {
  return mountedReaders.has(chapter);
}

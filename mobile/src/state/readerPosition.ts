import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ReaderLayout } from '../features/reader/readerSettings';

const READER_LAYOUTS: readonly ReaderLayout[] = ['wordByWord', 'mushaf'];

interface ReaderPositionState {
  lastReaderPath: string | null;
  lastReaderPaths: Partial<Record<ReaderLayout, string>>;
  set: (path: string) => void;
  setForLayout: (layout: ReaderLayout, path: string) => void;
}

export const useReaderPosition = create<ReaderPositionState>()(
  persist(
    (set, get) => ({
      lastReaderPath: null,
      lastReaderPaths: {},
      set: (path) => set({ lastReaderPath: path }),
      setForLayout: (layout, path) => set({
        lastReaderPath: path,
        lastReaderPaths: { ...get().lastReaderPaths, [layout]: path },
      }),
    }),
    {
      name: 'jariya.readerPos',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ lastReaderPath: s.lastReaderPath, lastReaderPaths: s.lastReaderPaths }),
      merge: mergeReaderPosition,
    },
  ),
);

export function mergeReaderPosition(persisted: unknown, current: ReaderPositionState): ReaderPositionState {
  const saved = (persisted ?? {}) as Partial<ReaderPositionState>;
  const savedPaths = (saved.lastReaderPaths ?? {}) as Record<string, unknown>;
  const lastReaderPaths: Partial<Record<ReaderLayout, string>> = {};
  for (const layout of READER_LAYOUTS) {
    const path = savedPaths[layout];
    if (typeof path === 'string') lastReaderPaths[layout] = path;
  }
  return {
    ...current,
    lastReaderPath: typeof saved.lastReaderPath === 'string' ? saved.lastReaderPath : null,
    lastReaderPaths,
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

/** Any reader is on screen (and saves its own position). */
export function isAnyReaderMounted(): boolean {
  return mountedReaders.size > 0;
}

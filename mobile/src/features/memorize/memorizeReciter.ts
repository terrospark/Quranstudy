import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Reciter, ReciterId, ReciterKind, ReciterSource } from '../../api/types';
import { isPopularReciter, reciterTiming } from '../reader/popularReciters';
import type { ReciterRef } from '../reader/readerSettings';

const AFASY: ReciterRef = { id: 7, kind: 'ayah', source: 'qf' };

/**
 * Memorize offers only reciters whose word timings Quran.com publishes for every surah: the
 * highlight follows each word exactly. Machine-made timings (mp3quran.net), ayah-only timings and
 * Quran.com recordings with gaps are left out.
 */
export function isPerfectlyTimed(r: { id: ReciterId; kind: ReciterKind; source: ReciterSource }): boolean {
  return r.source === 'qf' && isPopularReciter(r.id, r.kind, r.source) && reciterTiming(r.id, r.kind, r.source) === 'word';
}

export const perfectReciters = (list: readonly Reciter[]): Reciter[] => list.filter(isPerfectlyTimed);

/** A saved Memorize reciter if it is still perfectly timed, otherwise Mishari al-Afasy. */
export function memorizeReciterFrom(raw: unknown): ReciterRef {
  const r = (raw ?? {}) as Partial<ReciterRef>;
  const ok =
    (typeof r.id === 'number' || typeof r.id === 'string') &&
    (r.kind === 'ayah' || r.kind === 'chapter') &&
    r.source === 'qf' &&
    isPerfectlyTimed(r as ReciterRef);
  return ok ? { id: r.id!, kind: r.kind!, source: r.source! } : AFASY;
}

interface MemorizeReciterState extends ReciterRef {
  setReciter: (r: ReciterRef) => void;
}

/** The voice Memorize lessons play in, kept apart from the reader's own choice. */
export const useMemorizeReciter = create<MemorizeReciterState>()(
  persist(
    (set) => ({
      ...AFASY,
      setReciter: (r) => set(memorizeReciterFrom(r)),
    }),
    {
      name: 'jariya.memorizeReciter',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ id, kind, source }) => ({ id, kind, source }),
      merge: (saved, current) => ({ ...current, ...memorizeReciterFrom(saved) }),
    },
  ),
);

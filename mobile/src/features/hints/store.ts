import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useTips } from '../../state/tips';
import type { HintId } from './catalog';

export interface HintsState {
  done: HintId[];
  skips: Partial<Record<HintId, number>>;
  stopped: boolean;
  /** Counts "Show tips again", so a screen that stayed open underneath starts its visit over. Not saved. */
  resets: number;
  did: (id: HintId) => void;
  skipped: (id: HintId) => void;
  stopAll: () => void;
  reset: () => void;
}

export const useHints = create<HintsState>()(
  persist(
    (set) => ({
      done: [],
      skips: {},
      stopped: false,
      resets: 0,
      did: (id) => set((s) => (s.done.includes(id) ? s : { done: [...s.done, id] })),
      skipped: (id) => set((s) => ({ skips: { ...s.skips, [id]: (s.skips[id] ?? 0) + 1 } })),
      stopAll: () => set({ stopped: true }),
      reset: () => set((s) => ({ done: [], skips: {}, stopped: false, resets: s.resets + 1 })),
    }),
    {
      name: 'jariya.hints',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      partialize: (s) => ({ done: s.done, skips: s.skips, stopped: s.stopped }),
    },
  ),
);

/**
 * Callable outside React, and from every word tap in the Reader. When the hint is already done it
 * returns before touching the store: the persist layer writes to storage on every `set`, even one
 * that changes nothing.
 */
export function hintDid(id: HintId): void {
  const store = useHints.getState();
  if (store.done.includes(id)) return;
  store.did(id);
}

/** "Show tips again": clears the new store and the old one, so nobody stays silenced by either. */
export function resetAllHints(): void {
  useHints.getState().reset();
  useTips.getState().reset();
}

import { useCallback, useState, useSyncExternalStore } from 'react';

/** The part of a zustand persist store that says whether saved data has been read. */
interface Persisted {
  persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
}

/**
 * True once every given persisted store has read its saved data, so a screen does not
 * show the empty store as though it were the learner's. Pass the stores at module level;
 * the ones given on the first render are the ones watched.
 */
export function useHydrated(...stores: Persisted[]): boolean {
  const [watched] = useState(stores);
  const subscribe = useCallback(
    (notify: () => void) => {
      const stops = watched.map((s) => s.persist.onFinishHydration(notify));
      return () => stops.forEach((stop) => stop());
    },
    [watched],
  );
  return useSyncExternalStore(
    subscribe,
    () => watched.every((s) => s.persist.hasHydrated()),
    () => false,
  );
}

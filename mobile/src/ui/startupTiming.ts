import { useEffect } from 'react';

/**
 * Dev builds only: how long after launch the tabs fill, in the Metro log as `[startup] …`.
 * Imported early by the root layout, so this is close to the moment JavaScript started.
 */
export const STARTUP_AT = Date.now();

const logged = new Set<string>();

export function markStartup(label: string): void {
  if (!__DEV__ || logged.has(label)) return;
  logged.add(label);
  console.log(`[startup] ${label}: ${Date.now() - STARTUP_AT} ms`);
}

/** Logs `label` the first time `when` is true. */
export function useStartupMark(label: string, when: boolean): void {
  useEffect(() => {
    if (when) markStartup(label);
  }, [label, when]);
}

/** True for an answer the server sent in this run, not one saved from an earlier launch. */
export const fetchedThisRun = (dataUpdatedAt: number | undefined): boolean =>
  !!dataUpdatedAt && dataUpdatedAt >= STARTUP_AT;

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useActiveLearnerId } from '../../api/queries';
import { useLearner } from '../../state/learner';
import { STEADY_DAYS } from './steadyDays';

/**
 * The Arabic Ladder's progress on this phone, per Learner (ADR 0015, ADR 0022): the rungs marked
 * done, in the order done, and for each when it was last climbed or steadied and how many
 * steadyings it has passed. Kept apart from Look closer's store so neither needs a migration.
 */
export interface Climb {
  /** When the rung was last climbed or steadied (ms since 1970). */
  at: number;
  /** Steadyings passed, 0 to STEADY_DAYS.length. */
  n: number;
  /** The last steadying missed: the rung comes back the next day, whatever wait it had reached. */
  again?: boolean;
}

export type Climbs = Record<string, Climb>;

interface RouteState {
  done: Record<string, string[]>;
  climbs: Record<string, Climbs>;
  markDone: (learnerId: string, waypointId: string, now?: number) => void;
  /** Marks rungs done without a climb: the Learner knew them already, so they never come back for steadying. */
  skip: (learnerId: string, waypointIds: readonly string[]) => void;
  /** Takes the done mark off again (the Ground's "I can read Arabic" can be undone). */
  unmark: (learnerId: string, waypointIds: readonly string[]) => void;
  /** A steadying of one rung: right moves it to the next, longer wait; a miss brings it back the next day and keeps the wait it had reached. */
  steadied: (learnerId: string, waypointId: string, right: boolean, now?: number) => void;
}

/** Version 1 kept only `done`. Its rungs start their first wait when the app is updated. */
export function migrateRoute(persisted: unknown, version: number, now = Date.now()) {
  const old = (persisted ?? {}) as { done?: Record<string, string[]>; climbs?: Record<string, Climbs> };
  const done = old.done ?? {};
  if (version >= 2 && old.climbs) return { done, climbs: old.climbs };
  const climbs: Record<string, Climbs> = {};
  for (const [learnerId, ids] of Object.entries(done)) {
    climbs[learnerId] = Object.fromEntries(ids.map((id) => [id, { at: now, n: 0 }]));
  }
  return { done, climbs };
}

export const useRoute = create<RouteState>()(
  persist(
    (set) => ({
      done: {},
      climbs: {},
      markDone: (learnerId, waypointId, now = Date.now()) =>
        set((s) => {
          const mine = s.done[learnerId] ?? [];
          if (mine.includes(waypointId)) return s;
          return {
            done: { ...s.done, [learnerId]: [...mine, waypointId] },
            climbs: { ...s.climbs, [learnerId]: { ...s.climbs[learnerId], [waypointId]: { at: now, n: 0 } } },
          };
        }),
      skip: (learnerId, waypointIds) =>
        set((s) => {
          const mine = s.done[learnerId] ?? [];
          const fresh = waypointIds.filter((id) => !mine.includes(id));
          if (fresh.length === 0) return s;
          return { done: { ...s.done, [learnerId]: [...mine, ...fresh] } };
        }),
      unmark: (learnerId, waypointIds) =>
        set((s) => {
          const mine = s.done[learnerId] ?? [];
          if (!waypointIds.some((id) => mine.includes(id))) return s;
          const climbs = { ...s.climbs[learnerId] };
          for (const id of waypointIds) delete climbs[id];
          return {
            done: { ...s.done, [learnerId]: mine.filter((id) => !waypointIds.includes(id)) },
            climbs: { ...s.climbs, [learnerId]: climbs },
          };
        }),
      steadied: (learnerId, waypointId, right, now = Date.now()) =>
        set((s) => {
          const was = s.climbs[learnerId]?.[waypointId];
          if (!was) return s;
          const next: Climb = right ? { at: now, n: Math.min(was.n + 1, STEADY_DAYS.length) } : { at: now, n: was.n, again: true };
          return { climbs: { ...s.climbs, [learnerId]: { ...s.climbs[learnerId], [waypointId]: next } } };
        }),
    }),
    {
      name: 'jariya-grammar-route',
      storage: createJSONStorage(() => AsyncStorage),
      version: 2,
      migrate: (persisted, version) => migrateRoute(persisted, version) as RouteState,
    },
  ),
);

const NONE: string[] = [];
export const useDone = (learnerId: string | null) => useRoute((s) => (learnerId ? (s.done[learnerId] ?? NONE) : NONE));

const NO_CLIMBS: Climbs = {};
export const useClimbs = (learnerId: string | null) => useRoute((s) => (learnerId ? (s.climbs[learnerId] ?? NO_CLIMBS) : NO_CLIMBS));

/**
 * Whose ladder this is. The account's Learners come from the server, so with no signal and nothing
 * cached there is no active Learner yet; the one last chosen on this phone stands in, so a chapter
 * finished offline is still kept.
 */
export function useRouteLearnerId(): string | null {
  const active = useActiveLearnerId();
  const stored = useLearner((s) => s.learnerId);
  return active ?? stored ?? null;
}

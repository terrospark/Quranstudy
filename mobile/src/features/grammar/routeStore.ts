import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useActiveLearnerId } from '../../api/queries';
import { useIsGuest } from '../../state/auth';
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

/** Where a rung was left, so it opens there again with the same questions (ADR 0029). */
export interface Place {
  /** The visit's seed: the same one deals the same pages. */
  visit: number;
  at: number;
  /** Each question's first pick: right or missed. */
  picks: Readonly<Record<string, boolean>>;
  /**
   * The page order `at` was counted in (`layoutOf`); absent means 1. Optional on purpose: raising the
   * store's version would drop every place already kept on a phone.
   */
  layout?: number;
}

/** Whose ladder a guest climbs, until an account takes it over (ADR 0029). Never a server id. */
export const GUEST = 'guest';

interface RouteState {
  done: Record<string, string[]>;
  climbs: Record<string, Climbs>;
  /** Rungs left halfway, per Learner. */
  places: Record<string, Record<string, Place>>;
  /** Keeps the place reached in a rung, or lets go of it (null) when the rung is finished. */
  keepPlace: (learnerId: string, waypointId: string, place: Place | null) => void;
  markDone: (learnerId: string, waypointId: string, now?: number) => void;
  /** Marks rungs done without a climb: the Learner knew them already, so they never come back for steadying. */
  skip: (learnerId: string, waypointIds: readonly string[]) => void;
  /** Takes the done mark off again (the Ground's "I can read Arabic" can be undone). */
  unmark: (learnerId: string, waypointIds: readonly string[]) => void;
  /** A steadying of one rung: right moves it to the next, longer wait; a miss brings it back the next day and keeps the wait it had reached. */
  steadied: (learnerId: string, waypointId: string, right: boolean, now?: number) => void;
  /** Hands what a guest climbed on this phone to the Learner who signed in. The Learner's own progress wins. */
  adoptGuest: (learnerId: string) => void;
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
      places: {},
      keepPlace: (learnerId, waypointId, place) =>
        set((s) => {
          const mine = { ...s.places[learnerId] };
          if (place) mine[waypointId] = place;
          else if (mine[waypointId]) delete mine[waypointId];
          else return s;
          return { places: { ...s.places, [learnerId]: mine } };
        }),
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
      adoptGuest: (learnerId) =>
        set((s) => {
          if (learnerId === GUEST || !(s.done[GUEST] || s.climbs[GUEST] || s.places[GUEST])) return s;
          const { [GUEST]: done = [], ...allDone } = s.done;
          const { [GUEST]: climbs = {}, ...allClimbs } = s.climbs;
          const { [GUEST]: places = {}, ...allPlaces } = s.places;
          const mine = allDone[learnerId] ?? [];
          // A rung the Learner has done keeps their own waits, even when it was skipped and has none.
          const fresh = done.filter((id) => !mine.includes(id));
          const freshClimbs = Object.fromEntries(Object.entries(climbs).filter(([id]) => fresh.includes(id)));
          return {
            done: { ...allDone, [learnerId]: [...mine, ...fresh] },
            climbs: { ...allClimbs, [learnerId]: { ...freshClimbs, ...allClimbs[learnerId] } },
            places: { ...allPlaces, [learnerId]: { ...places, ...allPlaces[learnerId] } },
          };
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
 * Whose ladder this is. A guest climbs under GUEST. The account's Learners come from the server, so
 * with no signal and nothing cached there is no active Learner yet; the one last chosen on this
 * phone stands in, so a chapter finished offline is still kept.
 */
export function useRouteLearnerId(): string | null {
  const guest = useIsGuest();
  const active = useActiveLearnerId();
  const stored = useLearner((s) => s.learnerId);
  return guest ? GUEST : (active ?? stored ?? null);
}

/** After sign-in, the active Learner takes over what was climbed as a guest on this phone. */
export function useAdoptGuest() {
  const guest = useIsGuest();
  const active = useActiveLearnerId();
  const waiting = useRoute((s) => !!(s.done[GUEST] || s.climbs[GUEST] || s.places[GUEST]));
  const adoptGuest = useRoute((s) => s.adoptGuest);
  useEffect(() => {
    if (!guest && active && waiting) adoptGuest(active);
  }, [guest, active, waiting, adoptGuest]);
}

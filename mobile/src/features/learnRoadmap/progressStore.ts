import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useRoute, type Climb } from '../grammar/routeStore';
import { seedFromRoute } from './progress';

/**
 * The general-Arabic roadmap's progress on this phone, per Learner. Its own store (`jariya-roadmap`),
 * so the old Ladder store (`jariya-grammar-route`) is never written by this code. ADR 0023 and plan
 * section 6.
 */
interface RoadmapState {
  rulesDone: Record<string, string[]>;
  /** Steadying of each rule, same shape as the Ladder's climbs. */
  climbs: Record<string, Record<string, Climb>>;
  wordState: Record<string, Record<string, Climb>>;
  /** Learners whose old Ladder progress has been carried over. Set once, so seeding never runs twice. */
  seeded: Record<string, true>;
}

export const useRoadmap = create<RoadmapState>()(
  persist(
    () => ({
      rulesDone: {},
      climbs: {},
      wordState: {},
      seeded: {},
    }),
    {
      name: 'jariya-roadmap',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
    },
  ),
);

/**
 * Carries one Learner's old Ladder progress over to the roadmap. Does nothing until both stores
 * have loaded from storage, for a null Learner, or if already seeded. Progress already in the
 * roadmap wins over the old data. Not called anywhere yet: the new home calls it in Phase 3, so
 * Learners keep using the old Ladder until then.
 *
 * Returns true when it seeded this Learner.
 */
export function seedLearnerFromRoute(learnerId: string | null): boolean {
  if (!learnerId) return false;
  if (!useRoute.persist.hasHydrated() || !useRoadmap.persist.hasHydrated()) return false;
  const state = useRoadmap.getState();
  if (state.seeded[learnerId]) return false;

  const old = useRoute.getState();
  const carried = seedFromRoute(old.done[learnerId] ?? [], old.climbs[learnerId] ?? {});
  const mine = state.rulesDone[learnerId] ?? [];
  const mineClimbs = state.climbs[learnerId] ?? {};

  const rulesDone = [...new Set([...mine, ...carried.rulesDone])];
  // A rule the roadmap already has keeps its own climb, or none: the old data never overrides it.
  const mineSet = new Set(mine);
  const climbs: Record<string, Climb> = {};
  for (const [ruleId, climb] of Object.entries(carried.climbs)) if (!mineSet.has(ruleId)) climbs[ruleId] = climb;
  Object.assign(climbs, mineClimbs);
  useRoadmap.setState({
    rulesDone: { ...state.rulesDone, [learnerId]: rulesDone },
    climbs: { ...state.climbs, [learnerId]: climbs },
    seeded: { ...state.seeded, [learnerId]: true },
  });
  return true;
}

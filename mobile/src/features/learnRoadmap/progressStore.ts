import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useRoute, type Climb } from '../grammar/routeStore';
import { seedFromRoute } from './progress';
import { UNIT_IDS } from './levels';

/**
 * The general-Arabic roadmap's progress on this phone, per Learner. Its own store (`jariya-roadmap`),
 * so the old Ladder store (`jariya-grammar-route`) is never written by this code. ADR 0023 and plan
 * section 6.
 */
interface RoadmapState {
  /** Units finished, per Learner. A unit is a chapter (Level 1), so it is kept apart from rules. */
  unitsDone: Record<string, string[]>;
  rulesDone: Record<string, string[]>;
  /** Steadying of each rule, same shape as the Ladder's climbs. */
  climbs: Record<string, Record<string, Climb>>;
  wordState: Record<string, Record<string, Climb>>;
  /** Learners whose old Ladder progress has been carried over. Set once, so seeding never runs twice. */
  seeded: Record<string, true>;
  /** Finishes one unit for a Learner. Done units stay done. */
  markUnitDone: (learnerId: string, unitId: string) => void;
}

export const useRoadmap = create<RoadmapState>()(
  persist(
    (set) => ({
      unitsDone: {},
      rulesDone: {},
      climbs: {},
      wordState: {},
      seeded: {},
      markUnitDone: (learnerId, unitId) =>
        set((s) => {
          const mine = s.unitsDone[learnerId] ?? [];
          if (mine.includes(unitId)) return s;
          return { unitsDone: { ...s.unitsDone, [learnerId]: [...mine, unitId] } };
        }),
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
 * roadmap wins over the old data. The roadmap home calls it once both stores have loaded.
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
  // Level 1 units: a Ground chapter the Learner finished on the old Ladder is a finished unit here.
  const oldDone = old.done[learnerId] ?? [];
  const unitsMine = state.unitsDone[learnerId] ?? [];
  const unitsDone = [...new Set([...unitsMine, ...oldDone.filter((id) => UNIT_IDS.includes(id))])];
  // A rule the roadmap already has keeps its own climb, or none: the old data never overrides it.
  const mineSet = new Set(mine);
  const climbs: Record<string, Climb> = {};
  for (const [ruleId, climb] of Object.entries(carried.climbs)) if (!mineSet.has(ruleId)) climbs[ruleId] = climb;
  Object.assign(climbs, mineClimbs);
  useRoadmap.setState({
    unitsDone: { ...state.unitsDone, [learnerId]: unitsDone },
    rulesDone: { ...state.rulesDone, [learnerId]: rulesDone },
    climbs: { ...state.climbs, [learnerId]: climbs },
    seeded: { ...state.seeded, [learnerId]: true },
  });
  return true;
}

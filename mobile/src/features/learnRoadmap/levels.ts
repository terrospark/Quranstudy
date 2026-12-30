/**
 * The six levels of the general-Arabic roadmap (plan section 2 and Q2a), as content. Level 1 Reader
 * is the Ground chapters (g-01 to g-10): each one is a unit, and its lesson text is the Ladder's
 * chapter, found by the same id. Levels 2 to 6 have no units yet (Phase 4), so they are shown as
 * not ready and are never counted as done.
 *
 * Units have no roadmap rules yet: Level 1's rules are not in the roadmap (Q2a), so a unit here
 * completes on its chapter alone.
 */
import { ROUTE } from '../grammar/route';
import type { Level, Unit } from './types';

/** Level 1's chapters: the Ladder's waypoints with the g- ids. */
const READER = ROUTE.filter((w) => w.id.startsWith('g-'));

export const ROADMAP_UNITS: readonly Unit[] = READER.map((w) => ({
  id: w.id,
  levelId: 1,
  // The unit title is the chapter's point, in the Ladder's wording.
  title: w.point,
  rules: [],
  wordTopicIds: [],
  checkId: w.id,
}));

export const ROADMAP_LEVELS: readonly Level[] = [1, 2, 3, 4, 5, 6].map((number) => ({
  id: number,
  number,
  units: ROADMAP_UNITS.filter((u) => u.levelId === number).map((u) => u.id),
}));

export const UNIT_IDS: readonly string[] = ROADMAP_UNITS.map((u) => u.id);

export const unitById = (id: string) => ROADMAP_UNITS.find((u) => u.id === id);

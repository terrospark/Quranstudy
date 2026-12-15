import { ROUTE, nextChapter, type Waypoint } from '../route';
import { SENTENCE } from '../sentence';

/** What the ladder offers today: the next rung to climb, and how many climbed rungs want steadying. */
export interface TodayPlan {
  /** The first rung not yet climbed; null at the top. */
  next: Waypoint | null;
  /** Nothing climbed yet: the card says "Start here". */
  first: boolean;
  steady: number;
}

export function todayPlan(done: readonly string[], due: readonly string[]): TodayPlan {
  const climbed = ROUTE.some((w) => done.includes(w.id));
  return { next: nextChapter(done), first: !climbed, steady: due.length };
}

/** The highest climbed rung whose sentence the Learner can already say, or null before the first one. */
export function sayNow(done: readonly string[]): string | null {
  const from = ROUTE.findIndex((w) => w.id === SENTENCE[0]?.from);
  if (from < 0) return null;
  for (let i = ROUTE.length - 1; i >= from; i--) if (done.includes(ROUTE[i].id)) return ROUTE[i].id;
  return null;
}

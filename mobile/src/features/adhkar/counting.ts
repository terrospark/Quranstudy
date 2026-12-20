import type { counterState } from './logic';

/** A long count is told in thirties, as a misbaha is: a firmer tick at each multiple of this. */
export const MILESTONE = 33;
/** The shortest count that gets those ticks (66 and up, so a 100 has them at 33, 66 and 99). */
const MILESTONE_FROM = 2 * MILESTONE;

/** A dhikr said once, in one step, gets the compact bar; every longer count keeps the ring. */
export function isCompact(steps: readonly number[]): boolean {
  return steps.length === 1 && steps[0] === 1;
}

/**
 * Whether the tap that left the counter in `after` reached a milestone of a long count: a multiple
 * of 33 within a step of 66 or more, short of the end (the end has its own, fuller haptic).
 */
export function atMilestone(after: ReturnType<typeof counterState>): boolean {
  return !after.done && after.stepTarget >= MILESTONE_FROM && after.inStep > 0 && after.inStep % MILESTONE === 0;
}

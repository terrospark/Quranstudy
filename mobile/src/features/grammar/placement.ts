import type { Drill } from './content/make';
import { PRACTICE } from './practice';
import { ROUTE } from './route';

/** Rungs one placement question stands for. */
export const PLACEMENT_SPAN = 3;
/** The check stops at this many misses. */
export const PLACEMENT_MISSES = 2;

export interface PlacementQuestion {
  /** The first rung of the group this question stands for: where a Learner who misses it starts. */
  startId: string;
  /** The rung the question is taken from: the last of its group. */
  rungId: string;
  drill: Drill;
}

/**
 * Find your step: one question for every three rungs, in ladder order, each taken from the last
 * rung of its group (its last own question). Look-back rungs teach nothing new and are not asked.
 */
export function placementQuestions(): PlacementQuestion[] {
  const rungs = ROUTE.filter((w) => !w.review && (PRACTICE[w.id]?.length ?? 0) > 0);
  const out: PlacementQuestion[] = [];
  for (let i = 0; i < rungs.length; i += PLACEMENT_SPAN) {
    const group = rungs.slice(i, i + PLACEMENT_SPAN);
    const last = group[group.length - 1];
    const drills = PRACTICE[last.id];
    out.push({ startId: group[0].id, rungId: last.id, drill: drills[drills.length - 1] });
  }
  return out;
}

/** True once the check has nothing more to ask: two misses, or every question answered. */
export function placementOver(answers: readonly boolean[], total: number = placementQuestions().length): boolean {
  return answers.filter((a) => !a).length >= PLACEMENT_MISSES || answers.length >= total;
}

/**
 * Where the answers place a Learner: the first rung of the group of the second miss. One miss is
 * taken as a slip. `null` when fewer than two were missed: nothing on the ladder is left to place at.
 */
export function placedAt(answers: readonly boolean[]): string | null {
  const questions = placementQuestions();
  let misses = 0;
  for (let i = 0; i < answers.length && i < questions.length; i++) {
    if (!answers[i] && ++misses === PLACEMENT_MISSES) return questions[i].startId;
  }
  return null;
}

/** The rungs below `startId` (all of them when it is null) that are not yet marked done. */
export function rungsBelow(startId: string | null, done: readonly string[]): string[] {
  const at = startId === null ? ROUTE.length : ROUTE.findIndex((w) => w.id === startId);
  return ROUTE.slice(0, Math.max(at, 0))
    .map((w) => w.id)
    .filter((id) => !done.includes(id));
}

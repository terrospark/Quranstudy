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
 * Where the answers place a Learner: the first rung of the group of the second miss, or of the
 * first when the two came one after the other (then nothing above the first was shown to be
 * known). One miss with right answers after it is taken as a slip; a single miss on the very last
 * question places there, as nothing after it could show it was a slip. `null` when nothing on the
 * ladder is left to place at.
 */
export function placedAt(answers: readonly boolean[]): string | null {
  const questions = placementQuestions();
  let misses = 0;
  const upTo = Math.min(answers.length, questions.length);
  for (let i = 0; i < upTo; i++) {
    if (answers[i]) continue;
    if (++misses === PLACEMENT_MISSES) return questions[i > 0 && !answers[i - 1] ? i - 1 : i].startId;
  }
  const last = questions.length - 1;
  if (misses === 1 && answers.length >= questions.length && !answers[last]) return questions[last].startId;
  return null;
}

/** The rungs below `startId` (all of them when it is null) that are not yet marked done. */
export function rungsBelow(startId: string | null, done: readonly string[]): string[] {
  const at = startId === null ? ROUTE.length : ROUTE.findIndex((w) => w.id === startId);
  return ROUTE.slice(0, Math.max(at, 0))
    .map((w) => w.id)
    .filter((id) => !done.includes(id));
}

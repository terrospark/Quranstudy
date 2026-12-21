import type { DailyPortionState } from '../../api/types';
import { router } from '../../navigation/router';
import { useLearner } from '../../state/learner';
import { useMethodProgress } from '../methods/methodProgress';
import type { MethodId } from '../methods/methods';
import { useWeekdayPlan } from '../methods/weekdayPlanStore';
import { DEFAULT_METHOD, memorizeRun, memorizeRunPath } from './memorizeRun';

/**
 * The method the Memorize tab would use for this Learner: the one in their weekday plan, else the
 * one they were part-way through, else the app's default. Learners who never chose get the default.
 */
export function preferredMethod(learnerId: string | null | undefined): MethodId {
  if (!learnerId) return DEFAULT_METHOD;
  return (
    useWeekdayPlan.getState().byLearner[learnerId]?.plan.method ??
    useMethodProgress.getState().byLearner[learnerId]?.method ??
    DEFAULT_METHOD
  );
}

/**
 * Opens today's memorize slice. One place so every entry (Today heroes, the chooser, /done)
 * goes the same way: the method session on the first unticked ayat of the slice, marked as a
 * Daily Portion run. When the slice is missing or finished it opens the Memorize tab instead.
 */
export function openMemorizePortion(state?: DailyPortionState | null, learnerId?: string | null): void {
  const { learnerId: chosen, lastActive } = useLearner.getState();
  const method = preferredMethod(learnerId ?? chosen ?? lastActive);
  const run = memorizeRun(state, method);
  router.push((run ? memorizeRunPath(run, method) : '/memorize') as never);
}

import { router } from 'expo-router';
import { currentStep, useDailySession } from '../../state/dailySession';
import { useCelebration } from '../../state/learner';
import { routeFor } from './steps';

/**
 * Moves the guided session on. With a step left it opens that step; with none left it finishes on
 * the celebration (when the goal is met and today's has not shown) or on the summary. It replaces
 * the current screen, so Back from a step leads to Today, not to the step before.
 */
export function goNext(learnerId: string, date: string, ctx: { readRoute: string; goalMet: boolean }): void {
  const session = useDailySession.getState().sessionFor(learnerId, date);
  if (!session) return;
  const step = currentStep(session);
  if (step) {
    router.replace(routeFor(step.kind, ctx.readRoute));
    return;
  }
  const celebrate = ctx.goalMet && useCelebration.getState().shouldShow(learnerId, date);
  router.replace(celebrate ? '/done' : '/session/summary');
}

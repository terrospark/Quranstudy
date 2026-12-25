import { router } from '../../navigation/router';
import { currentStep, useDailySession } from '../../state/dailySession';
import { useCelebration } from '../../state/learner';
import { showStudy } from '../portion/openReadPortion';
import { routeFor } from './steps';

/**
 * Moves the guided session on. With a step left it opens that step; with none left it finishes on
 * the celebration (when the goal is met and today's has not shown) or on the summary.
 *
 * It first returns to Today and then opens the next screen on top of it, so whatever the person
 * opened along the way (a word sheet, a root page, a second reader) is cleared, and Back from any
 * step leads to Today rather than to a stale screen.
 */
export function goNext(learnerId: string, date: string, ctx: { readRoute: string; goalMet: boolean }): void {
  const session = useDailySession.getState().sessionFor(learnerId, date);
  if (!session) return;
  const step = currentStep(session);
  const celebrate = ctx.goalMet && useCelebration.getState().shouldShow(learnerId, date);
  const next = step ? routeFor(step.kind, ctx.readRoute) : celebrate ? '/done' : '/session/summary';
  if (step?.kind === 'read') showStudy();
  router.dismissTo('/(tabs)/today');
  router.push(next);
}

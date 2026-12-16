import { router } from '../../navigation/router';
import { localDate } from '../../api/dates';
import { useHifzDue } from '../../api/hifz';
import { isRootsUnavailable, useRootOfTheDay } from '../../api/roots';
import { currentStep, useDailySession, type StepKind } from '../../state/dailySession';
import { useReaderPosition } from '../../state/readerPosition';
import { chapterOfPath } from '../roots/RootOfTheDayCard';
import { buildSteps, routeFor } from './steps';

/**
 * What is on offer once today's portion is read: Review (when ayat are due), a root word, and a
 * reflection. Reading alone completes the Daily Portion, so these are optional and each can be
 * skipped. Returns null when there is nothing left to offer today.
 */
export function useGoFurther(learnerId: string | null): { steps: StepKind[]; start: () => void; open: (kind: StepKind) => void } | null {
  const date = localDate();
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const session = useDailySession((s) => (learnerId ? s.byLearner[learnerId] : undefined));
  const due = useHifzDue(learnerId);
  const roots = useRootOfTheDay(chapterOfPath(lastReaderPath), date);
  if (!learnerId) return null;

  const today = session && session.date === date ? session : null;
  // Only an outright "not imported yet" drops the root step; loading or a hiccup keeps it
  // (the step moves on by itself if the word cannot be found).
  const fresh = buildSteps({
    dueCount: due.data?.length ?? 0,
    rootsAvailable: !(roots.error && isRootsUnavailable(roots.error)),
  }).filter((kind) => kind !== 'read');
  const steps = today ? today.steps.filter((s) => s.state === 'todo' && s.kind !== 'read').map((s) => s.kind) : fresh;
  if (steps.length === 0) return null;

  const start = () => {
    const store = useDailySession.getState();
    if (!today) store.start(learnerId, date, steps);
    else if (currentStep(today)?.kind === 'read') store.complete(learnerId, 'read');
    // Back from any step leads to Today, as in the rest of the guided steps.
    router.dismissTo('/(tabs)/today');
    router.push(routeFor(steps[0]!, '/reader/1') as never);
  };
  /** Opens one step. A step screen only stays open for the session's current step, so the picked one goes first. */
  const open = (kind: StepKind) => {
    if (!steps.includes(kind)) return;
    useDailySession.getState().start(learnerId, date, [kind, ...steps.filter((other) => other !== kind)]);
    router.dismissTo('/(tabs)/today');
    router.push(routeFor(kind, '/reader/1') as never);
  };
  return { steps, start, open };
}

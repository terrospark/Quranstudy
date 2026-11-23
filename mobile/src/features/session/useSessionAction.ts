import { router } from 'expo-router';
import { localDate } from '../../api/dates';
import { isRootsUnavailable, useRootOfTheDay } from '../../api/roots';
import type { DailyPortionSlice } from '../../api/types';
import { copy } from '../../copy';
import { currentStep, useDailySession } from '../../state/dailySession';
import { useReaderPosition } from '../../state/readerPosition';
import { chapterOfPath } from '../roots/RootOfTheDayCard';
import { buildSteps, readStart, routeFor } from './steps';

/**
 * The daily session's one button: Start, then Continue where you left off, then (once every step
 * is done or skipped) a way to keep reading. Shared by the React Native and SwiftUI Today.
 */
export function useSessionAction(learnerId: string, portion: DailyPortionSlice | null, dueCount: number): { label: string; press: () => void } {
  const date = localDate();
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const session = useDailySession((s) => s.byLearner[learnerId]);
  const roots = useRootOfTheDay(chapterOfPath(lastReaderPath), date);

  const today = session && session.date === date ? session : null;
  const step = today ? currentStep(today) : null;
  const readRoute = readStart(portion, lastReaderPath);

  let label: string = copy.startSession;
  if (today && step) label = copy.continueSession(step.index + 1, today.steps.length);
  else if (today) label = copy.sessionDoneToday;

  const press = () => {
    if (!today) {
      // Only an outright "not imported yet" drops the root step; loading or a hiccup keeps it
      // (the step moves on by itself if the word cannot be found).
      const kinds = buildSteps({ dueCount, rootsAvailable: !(roots.error && isRootsUnavailable(roots.error)) });
      useDailySession.getState().start(learnerId, date, kinds);
      router.push(routeFor(kinds[0]!, readRoute));
    } else if (step) {
      router.push(routeFor(step.kind, readRoute));
    } else {
      router.push(lastReaderPath ?? '/reader/1');
    }
  };
  return { label, press };
}

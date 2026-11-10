import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { localDate } from '../../api/dates';
import { isRootsUnavailable, useRootOfTheDay } from '../../api/roots';
import type { WirdPortion } from '../../api/types';
import { copy } from '../../copy';
import { currentStep, useDailySession } from '../../state/dailySession';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { chapterOfPath } from '../roots/RootOfTheDayCard';
import { buildSteps, readStart, routeFor } from './steps';

interface Props {
  learnerId: string;
  /** Today's portion, or null with no daily goal. */
  portion: WirdPortion | null;
  dueCount: number;
}

/**
 * The one way into the guided session: Start, then Continue where you left off, then (once every
 * step is done or skipped) a way to keep reading. Rendered only once the portion and the due
 * count are known, so reading starts in the right place and the review is not dropped by mistake.
 */
export function SessionButton({ learnerId, portion, dueCount }: Props) {
  const j = useJariya();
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

  return (
    <View style={styles.pad}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={press}
        style={[styles.button, { backgroundColor: j.buttonFill }]}
      >
        <Text maxFontSizeMultiplier={1.3} style={[styles.text, { color: j.buttonInk }]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  button: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  text: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
});

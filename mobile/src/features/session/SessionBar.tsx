import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Animated, { FadeIn } from 'react-native-reanimated';
import { localDate } from '../../api/dates';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { copy } from '../../copy';
import { currentStep, useDailySession, type StepKind } from '../../state/dailySession';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';
import { goNext } from './navigate';
import { MAX_FONT_SCALE } from '../../theme/type';

/** The bar has a fixed height (its text does not scale past 1.2x) so screens can reserve room for it. */
export const SESSION_BAR_HEIGHT = 64;

interface BarState {
  learnerId: string;
  date: string;
  index: number;
  total: number;
  readProgress: { done: number; total: number } | null;
  ready: boolean;
  nextText: string;
  goalMet: boolean;
}

/** Everything the bar needs, or null when no guided session is showing this step. */
function useBarState(step: StepKind): BarState | null {
  const learnerId = useActiveLearnerId();
  const date = localDate();
  const session = useDailySession((s) => (learnerId ? s.byLearner[learnerId] : undefined));
  const dailyPortion = useDailyPortion(learnerId).data;

  if (!learnerId || !session || session.date !== date) return null;
  const cur = currentStep(session);
  if (!cur || cur.kind !== step) return null;

  const portion = dailyPortion?.portion ?? null;
  const later = session.steps.slice(cur.index + 1).find((s) => s.state === 'todo');
  return {
    learnerId,
    date,
    index: cur.index,
    total: session.steps.length,
    readProgress: step === 'read' && portion ? { done: portion.done.length, total: portion.total } : null,
    // Reading is done when today's portion is complete (with no goal, up to the reader), or when the
    // day is already finished another way (memorizing). The review moves on by finishing. The root
    // and reflect steps are read at the person's own pace.
    ready:
      step === 'read'
        ? dailyPortion !== undefined && (!portion || portion.remaining === 0 || dailyPortion.today.completed)
        : step !== 'review',
    nextText: later ? copy.nextStep(copy.stepLabel[later.kind]) : copy.finish,
    goalMet: !!dailyPortion?.today.completed,
  };
}

/** Whether the bar shows for this step, so a screen can leave room for it. */
export const useSessionBarVisible = (step: StepKind): boolean => useBarState(step) !== null;

/** The guided session's strip: where you are, Skip, and Next once the step is done. */
export function SessionBar({ step }: { step: StepKind }) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const bar = useBarState(step);
  if (!bar) return null;

  const move = (finishStep: 'done' | 'skipped') => {
    const store = useDailySession.getState();
    if (finishStep === 'done') store.complete(bar.learnerId, step);
    else store.skip(bar.learnerId, step);
    goNext(bar.learnerId, bar.date, { readRoute: '/reader/1', goalMet: bar.goalMet });
  };

  return (
    <View style={[styles.bar, { backgroundColor: j.card, borderTopColor: j.cardBorder }]}>
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.step, { color: j.ink }]}>
          {copy.sessionStep(bar.index + 1, bar.total, copy.stepLabel[step])}
        </Text>
        {bar.readProgress && (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.sub, { color: j.muted }]}>
            {copy.readCount(bar.readProgress.done, bar.readProgress.total)}
          </Text>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.skip} onPress={() => move('skipped')} style={styles.skip}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.skipText, { color: j.soft }]}>
          {copy.skip}
        </Text>
      </Pressable>
      {bar.ready && (
        <Animated.View entering={FadeIn.duration(reduceMotion ? 0 : 200)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bar.nextText}
            onPress={() => move('done')}
            style={[styles.next, { backgroundColor: j.buttonFill }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.nextText, { color: j.buttonInk }]}>
              {bar.nextText}
            </Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: SESSION_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  text: { flex: 1, gap: 2 },
  step: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 13 },
  skip: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  skipText: { fontFamily: 'Inter-Medium', fontSize: 14 },
  next: { minHeight: 44, borderRadius: 22, paddingHorizontal: 14, justifyContent: 'center' },
  nextText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});

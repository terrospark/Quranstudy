import { router } from '../../navigation/router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDate } from '../../api/dates';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { copy } from '../../copy';
import { useDailySession } from '../../state/dailySession';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/primitives/Card';
import { sheet } from '../reader/sheetStyles';

/** What the session covered, one line per step. Reached when the goal's celebration is not due. */
export function SessionSummary() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId();
  const session = useDailySession((s) => (learnerId ? s.byLearner[learnerId] : undefined));
  const portion = useDailyPortion(learnerId).data?.portion ?? null;
  const valid = session && session.date === localDate() ? session : null;

  // No session today (a stale link): nothing to summarise, so go back to Today.
  const hadSession = useRef(!!valid);
  useEffect(() => {
    if (!hadSession.current) router.dismissTo('/(tabs)/today');
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top + 24 }]}>
      <Text accessibilityRole="header" style={[sheet.heading, styles.title, { color: j.ink }]}>
        {copy.sessionDone}
      </Text>
      <Card testID="session-summary-card" style={styles.card}>
        {(valid?.steps ?? [])
          .filter((s) => s.state !== 'todo')
          .map((s) => (
            <Text key={s.kind} style={[sheet.rowText, { color: j.ink }]}>
              {s.kind === 'read' && s.state === 'done' && portion
                ? copy.summaryRead(portion.done.length)
                : copy.summaryStep(copy.stepLabel[s.kind], s.state as 'done' | 'skipped')}
            </Text>
          ))}
      </Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.sessionDoneButton}
        onPress={() => router.dismissTo('/(tabs)/today')}
        style={[sheet.button, styles.done, { backgroundColor: j.buttonFill, marginBottom: insets.bottom + 16 }]}
      >
        <Text style={[sheet.buttonText, { color: j.buttonInk }]}>{copy.sessionDoneButton}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, gap: 20 },
  title: { textAlign: 'center' },
  card: { padding: 20, gap: 10 },
  done: { alignSelf: 'stretch', marginTop: 'auto' },
});

import { QuranText } from '../../ui/QuranText';
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDate } from '../../api/dates';
import { copy } from '../../copy';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { useDailySession } from '../../state/dailySession';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { Card } from '../../ui/primitives/Card';
import { sheet } from '../reader/sheetStyles';
import { useReflectionText } from '../today/useReflectionText';
import { goNext } from './navigate';
import { SessionBar, useSessionBarVisible } from './SessionBar';
import { useStepGuard } from './useStepGuard';

/** The day's reflection, larger and unhurried. */
export function ReflectStep() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  useStepGuard('reflect');
  const active = useSessionBarVisible('reflect');
  const learnerId = useActiveLearnerId();
  const dailyPortion = useDailyPortion(learnerId);
  const reflection = useReflectionText();

  // Nothing to reflect on today: finish this step quietly.
  const left = useRef(false);
  useEffect(() => {
    if (reflection.status !== 'empty' || !active || !learnerId || left.current) return;
    left.current = true;
    useDailySession.getState().complete(learnerId, 'reflect');
    goNext(learnerId, localDate(), { readRoute: '/reader/1', goalMet: !!dailyPortion.data?.today.completed });
  }, [reflection.status, active, learnerId, dailyPortion.data]);

  let body;
  if (reflection.status === 'error') {
    body = <ErrorCard error={reflection.error} message={copy.errorReflection} onRetry={reflection.retry} />;
  } else if (reflection.status === 'ready') {
    body = (
      <Card testID="session-reflection-card" style={styles.reflectionCard}>
        <QuranText accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink }]}>{reflection.arabic}</QuranText>
        {reflection.translation.length > 0 && (
          <Text style={[styles.translation, { color: j.ink }]}>{`“${reflection.translation}”`}</Text>
        )}
        <Text style={[styles.credit, { color: j.muted }]}>{reflection.credit}</Text>
      </Card>
    );
  } else {
    body = <Shimmer width="100%" height={220} radius={14} />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <SessionBar step="reflect" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
          Reflection of the day
        </Text>
        {body}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: 20, gap: 16 },
  reflectionCard: { padding: 20, gap: 16 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 32, lineHeight: 68, textAlign: 'center', writingDirection: 'rtl' },
  translation: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 26 },
  credit: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});

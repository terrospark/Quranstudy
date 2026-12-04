import { router } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../src/api/queries';
import { copy } from '../../src/copy';
import { inMvp } from '../../src/features/mvp';
import { WeekdayPlanSetup } from '../../src/features/methods/WeekdayPlanSetup';
import { Loading } from '../../src/features/hifzTest/HifzTestSession';
import { useWeekdayPlan } from '../../src/features/methods/weekdayPlanStore';
import { useHydrated } from '../../src/state/useHydrated';
import { useJariya } from '../../src/theme/theme';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { Icon } from '../../src/ui/icons';

/** Plan new ayat on chosen weekdays; saving or removing returns to Memorize. */
export default function MemorizePlanRoute() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId();
  const entry = useWeekdayPlan((s) => (learnerId ? s.byLearner[learnerId] : undefined));
  // The saved plan is read before the editor opens: saving an editor opened on the empty store would replace it.
  const hydrated = useHydrated(useWeekdayPlan);
  const allowed = inMvp('memorizationMethods') && !!learnerId;

  const exit = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/memorize')), []);
  useEffect(() => {
    if (!allowed) router.replace('/memorize');
  }, [allowed]);
  if (!allowed || !learnerId) return null;

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={exit} style={styles.close}>
          <Icon name="close" color={j.ink} size={22} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
          {copy.planTitle}
        </Text>
        <View style={styles.close} />
      </View>
      {!hydrated ? (
        <Loading />
      ) : (
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.pad}>
            <WeekdayPlanSetup
              key={learnerId}
              initial={entry?.plan ?? null}
              onSave={(plan) => {
                useWeekdayPlan.getState().setPlan(learnerId, plan);
                exit();
              }}
              onRemove={() => {
                useWeekdayPlan.getState().clearPlan(learnerId);
                exit();
              }}
            />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 52 },
  close: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24, textAlign: 'center' },
  body: { gap: 16, paddingTop: 8 },
  pad: { paddingHorizontal: 20 },
});

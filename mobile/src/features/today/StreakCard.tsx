import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useActiveLearnerId, useMe, useWird } from '../../api/queries';
import { useCelebration } from '../../state/learner';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { ShimmerList } from '../../ui/Shimmer';
import { RippleStreak } from '../../ui/ripple/RippleStreak';
import { copy } from '../../copy';

/**
 * The streak as a Ripple. A wird finished elsewhere leaves a pending celebration; it is
 * taken once when Today gains focus and kept for that visit, so a re-render or remount
 * never plays it twice.
 */
export function StreakCard() {
  const j = useJariya();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const wird = useWird(learnerId);
  const [celebrate, setCelebrate] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (useCelebration.getState().take()) setCelebrate(true);
      return () => setCelebrate(false);
    }, []),
  );

  const state = wird.data;
  if (!state) {
    // The wird card shows the retry card for these; nothing to repeat here.
    if (wird.error || me.error || (me.data && !learnerId)) return null;
    return (
      <View style={styles.pad}>
        <ShimmerList rows={1} rowHeight={116} />
      </View>
    );
  }
  if (!state.settings) return null;

  const { current, graceAvailable } = state.streak;
  const subtitle = graceAvailable
    ? `Your Ripple grows a ring each day. ${copy.restDay}.`
    : 'Your Ripple grows a ring each day.';
  return (
    <Glass testID="streak-card" style={styles.card}>
      <RippleStreak days={current} celebrate={celebrate} />
      <View style={styles.texts}>
        <Text style={[styles.title, { color: j.ink }]}>
          {current > 0 ? copy.streakDays(current) : copy.startStreak}
        </Text>
        <Text style={[styles.detail, { color: j.soft }]}>{subtitle}</Text>
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 20 },
  texts: { flex: 1, gap: 4 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 20 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});

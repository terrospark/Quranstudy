import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import type { DayBand } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { bandLine } from './bands';

interface Props {
  band: DayBand;
  date: Date;
  name?: string;
  streak?: number | null;
}

/** The time of day, optional personal greeting & streak pill, and the river's title. */
export function TodayHeader({ band, date, name, streak }: Props) {
  const j = useJariya();
  const hasStreak = typeof streak === 'number' && streak > 0;
  return (
    <View style={styles.root}>
      <View style={styles.topRow}>
        <View style={styles.metaCol}>
          {name ? (
            <Text numberOfLines={1} style={[styles.greeting, { color: j.accent }]}>
              {copy.greeting(name)}
            </Text>
          ) : null}
          <Text style={[styles.band, { color: j.soft }]}>{bandLine(band, date)}</Text>
        </View>
        {hasStreak ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.streakDays(streak)}
            onPress={() => {
              void haptics.select();
              router.navigate('/family');
            }}
            style={({ pressed }) => [
              styles.streakPill,
              {
                backgroundColor: withAlpha(j.accent, 0.12),
                borderColor: withAlpha(j.accent, 0.28),
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <View style={[styles.streakDot, { backgroundColor: j.accent }]} />
            <Text style={[styles.streakText, { color: j.ink }]}>
              {`${streak}d`}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
        {copy.riverTitle[band]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4, paddingRight: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  metaCol: { flex: 1, gap: 1 },
  greeting: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.2 },
  band: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.3 },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  streakDot: { width: 6, height: 6, borderRadius: 3 },
  streakText: { fontFamily: 'Inter-SemiBold', fontSize: 12, fontVariant: ['tabular-nums'] },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 30, lineHeight: 36 },
});

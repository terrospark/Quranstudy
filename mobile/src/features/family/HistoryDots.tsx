import { StyleSheet, Text, View } from 'react-native';
import type { WirdDay, WirdDayStatus } from '../../api/family';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { copy } from '../../copy';

const WORD: Record<WirdDayStatus, string> = { done: 'done', missed: 'missed', grace: 'rest day' };

interface Props {
  days: WirdDay[];
  current: number | null;
  longest: number | null;
}

/** The last days of wird as dots (done / missed / grace) with the current and longest streak. */
export function HistoryDots({ days, current, longest }: Props) {
  const j = useJariya();
  const done = days.filter((d) => d.status === 'done').length;
  return (
    <View style={{ gap: 10 }}>
      <View
        accessible
        accessibilityLabel={`Last ${days.length} days: ${done} done`}
        style={styles.dots}
      >
        {days.map((d) => (
          <View
            key={d.date}
            testID={`day-${d.status}`}
            accessibilityLabel={`${d.date} ${WORD[d.status]}`}
            style={[
              styles.dot,
              { borderColor: withAlpha(j.bg, 0) },
              d.status === 'done' && { backgroundColor: j.accent, borderColor: j.accent },
              d.status === 'grace' && { borderColor: j.accent },
              d.status === 'missed' && { borderColor: j.outline },
            ]}
          >
            {d.status === 'grace' && <View style={[styles.half, { backgroundColor: j.accent }]} />}
          </View>
        ))}
      </View>
      {(current !== null || longest !== null) && (
        <Text style={[styles.streak, { color: j.soft }]}>
          {`${copy.streakDays(current ?? 0)} · ${copy.longest(longest ?? 0)}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  // Grace: a ring with a filled core, between a filled (done) and an empty (missed) dot.
  half: { width: 8, height: 8, borderRadius: 4 },
  streak: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});

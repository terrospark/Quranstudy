import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { DailyPortionDay } from '../../api/family';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Drops } from '../river/WeekDrops';

interface Props {
  days: DailyPortionDay[];
  current: number | null;
  longest: number | null;
}

/** The last days as water drops (oldest first; rest days outlined) with the current and longest streak. */
export function HistoryDots({ days, current, longest }: Props) {
  const j = useJariya();
  return (
    <View style={{ gap: 10 }}>
      <Drops
        days={days}
        label={(done, open) => copy.historyDrops(done, days.length, open)}
        style={styles.wrap}
      />
      {(current !== null || longest !== null) && (
        <Text style={[styles.streak, { color: j.soft }]}>
          {`${copy.streakDays(current ?? 0)} · ${copy.longest(longest ?? 0)}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexWrap: 'wrap', rowGap: 8 },
  streak: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});

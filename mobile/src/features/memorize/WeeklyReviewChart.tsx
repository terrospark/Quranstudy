import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { type } from '../../theme/type';

export interface DayReviewStat {
  day: string; // e.g. "M", "T", "W"
  count: number;
  date: string;
}

interface WeeklyReviewChartProps {
  days: DayReviewStat[];
}

export const WeeklyReviewChart = memo(function WeeklyReviewChart({ days }: WeeklyReviewChartProps) {
  const j = useJariya();

  const maxCount = Math.max(1, ...days.map((d) => d.count));
  const totalThisWeek = days.reduce((sum, d) => sum + d.count, 0);

  return (
    <View testID="weekly-review-chart" style={styles.root}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: j.ink }]}>Weekly reviews</Text>
        <Text style={[styles.subtitle, { color: j.soft }]}>
          {totalThisWeek > 0 ? `${totalThisWeek} ayahs reviewed this week` : 'No reviews recorded yet this week'}
        </Text>
      </View>

      <View style={styles.chartRow}>
        {days.map((d, index) => {
          const heightPercent = Math.min(100, Math.max(8, Math.round((d.count / maxCount) * 100)));
          const active = d.count > 0;

          return (
            <View key={`${d.date || index}`} style={styles.dayColumn}>
              {d.count > 0 ? (
                <Text style={[styles.countLabel, { color: j.ink }]}>{d.count}</Text>
              ) : (
                <View style={styles.countPlaceholder} />
              )}
              <View style={[styles.barTrack, { backgroundColor: j.hairline }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${heightPercent}%`,
                      backgroundColor: active ? j.madinah : 'transparent',
                    },
                  ]}
                />
              </View>
              <Text style={[styles.dayLabel, { color: active ? j.ink : j.soft }]}>{d.day}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    paddingVertical: 12,
    gap: 12,
  },
  header: {
    gap: 4,
  },
  title: {
    fontFamily: type.display,
    fontSize: 20,
    lineHeight: 26,
  },
  subtitle: {
    fontFamily: type.ui,
    fontSize: 14,
    lineHeight: 18,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingHorizontal: 8,
    height: 110,
  },
  dayColumn: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  countLabel: {
    fontFamily: type.uiSemiBold,
    fontSize: 11,
    minHeight: 14,
  },
  countPlaceholder: {
    minHeight: 14,
  },
  barTrack: {
    width: 20,
    height: 64,
    borderRadius: 4,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    borderRadius: 4,
  },
  dayLabel: {
    fontFamily: type.ui,
    fontSize: 12,
  },
});

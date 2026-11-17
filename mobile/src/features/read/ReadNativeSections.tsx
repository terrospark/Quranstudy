import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { TOTAL_AYAT, type Chapter } from '../../api/types';
import { copy } from '../../copy';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { Glass } from '../../ui/Glass';
import { NumberRing } from '../reader/SurahList';
import type { WeekDay } from './weekDays';

type ReadStatsProps = {
  streak: number;
  week: WeekDay[];
  points: number | null;
  seconds: number;
  ayatRead: number;
};

export function ReadStatsNative({ streak, week, points, seconds, ayatRead }: ReadStatsProps) {
  const j = useJariya();
  const tiles = [
    { key: 'points', value: points === null ? copy.noPoints : formatCompact(points), caption: copy.statPoints },
    { key: 'time', value: formatDuration(seconds), caption: copy.statTime },
    { key: 'done', value: formatPercent(ayatRead, TOTAL_AYAT), caption: copy.statCompleted },
  ];
  return (
    <View style={styles.statsBlock}>
      <Glass radius={16} style={styles.weekCard}>
        <View style={styles.weekDots}>
          {week.map((day) => (
            <View
              key={day.date}
              accessibilityLabel={`${day.name}, ${day.status}`}
              style={[
                styles.weekDot,
                { backgroundColor: day.status === 'done' ? j.teal : day.status === 'today' ? j.surface : j.track },
                day.status === 'today' && { borderColor: j.ink, borderWidth: 1.5 },
              ]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.weekLetter, { color: day.status === 'today' ? j.ink : j.soft }]}>
                {day.status === 'done' ? '✓' : day.letter}
              </Text>
            </View>
          ))}
        </View>
      </Glass>
      <View style={styles.statsRow}>
        <StatTile value={String(streak)} caption={copy.statStreak} />
        {tiles.map((tile) => (
          <StatTile key={tile.key} value={tile.value} caption={tile.caption} />
        ))}
      </View>
    </View>
  );
}

function StatTile({ value, caption }: { value: string; caption: string }) {
  const j = useJariya();
  return (
    <Glass radius={16} style={styles.statTile}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.statValue, { color: j.ink }]}>{value}</Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.statCaption, { color: j.muted }]}>{caption}</Text>
    </Glass>
  );
}

export type RecentNativeItem = { chapter: Chapter; verse: number; when: string };

export function ContinueNative({
  items,
  onOpen,
}: {
  items: RecentNativeItem[];
  onOpen: (item: RecentNativeItem) => void;
}) {
  const j = useJariya();
  if (!items.length) return null;
  return (
    <View style={styles.continueSection}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionLabel, { color: j.soft }]}>{copy.continueReading}</Text>
      <Glass radius={20} style={styles.recentCard} testID="recent-pages-card">
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.recentTitle, { color: j.ink }]}>
          {`Recent pages (${items.length})`}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
          {items.map((item) => (
            <Pressable
              key={item.chapter.id}
              testID="recent-page-pill"
              accessibilityRole="button"
              accessibilityLabel={`${item.chapter.nameSimple}, ${item.when}`}
              onPress={() => onOpen(item)}
              style={[styles.pill, { backgroundColor: j.card, borderColor: j.cardBorder }]}
            >
              <NumberRing n={item.chapter.id} />
              <View style={styles.pillText}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.pillName, { color: j.ink }]}>
                  {item.chapter.nameSimple}
                </Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillDate, { color: j.muted }]}>{item.when}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  statsBlock: { gap: 10 },
  statsRow: { flexDirection: 'row', gap: 8 },
  statTile: { flex: 1, minWidth: 0, paddingHorizontal: 14, paddingVertical: 12, justifyContent: 'center', gap: 2 },
  statValue: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  statCaption: { fontFamily: 'Inter-Regular', fontSize: 12 },
  weekCard: { paddingHorizontal: 12, paddingVertical: 15, justifyContent: 'center', alignItems: 'center' },
  weekDots: { flexDirection: 'row', gap: 5 },
  weekDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  weekLetter: { fontFamily: 'Inter-Medium', fontSize: 11 },
  continueSection: { gap: 8 },
  sectionLabel: { fontFamily: 'Inter-Medium', fontSize: 14 },
  recentCard: { gap: 10, padding: 14 },
  recentTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  pills: { gap: 8, paddingRight: 2 },
  pill: { minWidth: 164, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 16, padding: 10 },
  pillText: { flex: 1, gap: 2 },
  pillName: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  pillDate: { fontFamily: 'Inter-Regular', fontSize: 12 },
});

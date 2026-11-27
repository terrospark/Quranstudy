import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { TOTAL_AYAT, type Chapter } from '../../api/types';
import { copy } from '../../copy';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { NumberRing } from '../reader/SurahList';
import type { WeekDay } from './weekDays';

type ReadStatsProps = {
  streak: number;
  week: WeekDay[];
  points: number | null;
  seconds: number;
  ayatRead: number;
};

export function ReadStatsNative({ streak, week, seconds, ayatRead }: ReadStatsProps) {
  const j = useJariya();
  const tiles: { key: string; icon: IconName; value: string; caption: string }[] = [
    { key: 'streak', icon: 'star', value: streak > 0 ? String(streak) : '–', caption: copy.statStreak },
    { key: 'ayat', icon: 'book', value: formatCompact(ayatRead), caption: copy.statAyat },
    { key: 'time', icon: 'sun', value: formatDuration(seconds), caption: copy.statTime },
    { key: 'done', icon: 'check', value: formatPercent(ayatRead, TOTAL_AYAT), caption: copy.statCompleted },
  ];
  return (
    <View testID="read-stats" style={[styles.statsBlock, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.statsLabel, { color: j.soft }]}>{copy.statThisWeek}</Text>
      <View style={styles.weekDots}>
        {week.map((day) => (
          <View key={day.date} style={styles.weekSlot}>
            <View
              accessibilityLabel={`${day.name}, ${day.status}`}
              style={[
                styles.weekDot,
                { backgroundColor: day.status === 'done' ? j.accent : day.status === 'today' ? j.tintFill : j.track },
                day.status === 'today' && { borderColor: j.accent, borderWidth: 1.5 },
              ]}
            >
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.weekLetter, { color: day.status === 'done' ? j.buttonInk : day.status === 'today' ? j.tintInk : j.soft }]}
              >
                {day.status === 'done' ? '✓' : day.letter}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <View style={[styles.statsDivider, { backgroundColor: j.cardBorder }]} />
      <View style={styles.statsRow}>
        {tiles.map((tile) => (
          <View key={tile.key} accessible accessibilityLabel={`${tile.caption}: ${tile.value}`} style={styles.statTile}>
            <View style={[styles.statIcon, { backgroundColor: j.tintFill }]}>
              <Icon name={tile.icon} size={16} color={j.tintInk} />
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} adjustsFontSizeToFit style={[styles.statValue, { color: j.ink }]}>
              {tile.value}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} adjustsFontSizeToFit style={[styles.statCaption, { color: j.muted }]}>
              {tile.caption}
            </Text>
          </View>
        ))}
      </View>
    </View>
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
  statsBlock: { borderRadius: shape.cardRadius, borderWidth: 1, padding: shape.cardPadding, gap: 14 },
  statsLabel: { fontFamily: 'Inter-Medium', fontSize: 13 },
  statsDivider: { height: StyleSheet.hairlineWidth },
  statsRow: { flexDirection: 'row', gap: 4 },
  statTile: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  statIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  statCaption: { fontFamily: 'Inter-Regular', fontSize: 12 },
  weekDots: { flexDirection: 'row' },
  weekSlot: { flex: 1, alignItems: 'center' },
  weekDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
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

import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { TOTAL_AYAT, type Chapter } from '../../api/types';
import { copy } from '../../copy';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { arabicLineHeight } from '../../theme/arabicLine';
import { heroColours } from '../today/heroColours';
import { Icon, type IconName } from '../../ui/icons';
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

/**
 * "Continue reading", as the prototype draws it: one filled card for the latest read, saying the
 * ayah it opens on, with the surah's Arabic name. Older reads are the rows in the list below.
 */
export function ContinueNative({
  items,
  onOpen,
}: {
  items: RecentNativeItem[];
  onOpen: (item: RecentNativeItem) => void;
}) {
  const j = useJariya();
  const item = items[0];
  if (!item) return null;
  const hero = heroColours(j);
  const line = copy.continueFromVerse(item.verse);
  return (
    <Pressable
      testID="continue-card"
      accessibilityRole="button"
      accessibilityLabel={`${line}, ${item.chapter.nameSimple}`}
      onPress={() => onOpen(item)}
      style={[styles.continueCard, { backgroundColor: hero.fill }]}
    >
      <View style={styles.continueText}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.continueLine, { color: hero.ink }]}>{line}</Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.continueName, { color: hero.ink }]}>{item.chapter.nameSimple}</Text>
      </View>
      <Text
        accessibilityLanguage="ar"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.continueArabic, { color: hero.ink, lineHeight: arabicLineHeight(24) }]}
      >
        {item.chapter.nameArabic}
      </Text>
    </Pressable>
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
  continueCard: { borderRadius: 24, padding: 16, minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 14 },
  continueText: { flex: 1, minWidth: 0, gap: 2 },
  continueLine: { fontFamily: 'Inter-Regular', fontSize: 13, opacity: 0.9 },
  continueName: { fontFamily: typeTokens.display, fontSize: 19 },
  continueArabic: { fontFamily: 'AmiriQuran', fontSize: 24, writingDirection: 'rtl' },
});

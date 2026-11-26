import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { Glass } from '../../ui/Glass';
import { NumberRing } from '../reader/SurahList';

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

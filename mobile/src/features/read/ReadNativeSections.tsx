import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { arabicLineHeight } from '../../theme/arabicLine';
import { HeroBackdrop } from '../today/HeroBackdrop';
import { heroColours } from '../today/heroColours';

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
      <HeroBackdrop fill={hero.fill} ink={hero.ink} metal={j.gold} />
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
  continueCard: { borderRadius: 24, padding: 16, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, overflow: 'hidden' },
  continueText: { flex: 1, minWidth: 0, gap: 2 },
  continueLine: { fontFamily: 'Inter-Regular', fontSize: 13 },
  continueName: { fontFamily: typeTokens.display, fontSize: 17 },
  continueArabic: { fontFamily: 'AmiriQuran', fontSize: 22, writingDirection: 'rtl' },
});

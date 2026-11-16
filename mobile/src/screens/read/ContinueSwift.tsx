import { HStack, Image, ScrollView, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { clipShape, foregroundStyle, frame, offset } from '@expo/ui/swift-ui/modifiers';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { useLayout } from '../../ui/sand/useLayout';
import { SwiftCard, swiftFont } from '../../ui/swift';

/** The Sand star badge: an eight-point seal in gold with the surah number. */
export function StarBadgeSwift({ n, size = 36 }: { n: number; size?: number }) {
  const j = useJariya();
  return (
    <ZStack alignment="center" modifiers={[frame({ width: size, height: size })]}>
      <Image systemName="seal.fill" size={Math.round(size * 0.9)} color={j.goldBadge} />
      <Text modifiers={[swiftFont('uiSemiBold', Math.round(size * 0.36)), foregroundStyle(j.ink)]}>{String(n)}</Text>
    </ZStack>
  );
}

export type ContinueItem = { chapter: Chapter; verse: number; when: string };

/** "Continue reading": a horizontal row of cards for the surahs read most recently. */
export function ContinueSwift({ items, onOpen }: { items: ContinueItem[]; onOpen: (item: ContinueItem) => void }) {
  const j = useJariya();
  const { isTablet } = useLayout();
  if (items.length === 0) return null;
  const width = isTablet ? 280 : 240;
  const height = isTablet ? 96 : 88;
  return (
    <VStack alignment="leading" spacing={8}>
      <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.soft)]}>{copy.continueReading}</Text>
      <ScrollView axes="horizontal" showsIndicators={false}>
        <HStack spacing={12}>
          {items.map((item) => {
            const line = `${copy.verseAt(item.verse)} · ${item.when}`;
            return (
              <ZStack key={item.chapter.id} testID="continue-card-frame" alignment="bottomTrailing" modifiers={[frame({ width, height }), clipShape('roundedRectangle', 24)]}>
                <SwiftCard onPress={() => onOpen(item)} label={`${item.chapter.nameSimple}, ${line}`}>
                  <HStack spacing={12} alignment="center">
                    <StarBadgeSwift n={item.chapter.id} />
                    <VStack alignment="leading" spacing={2}>
                      <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{item.chapter.nameSimple}</Text>
                      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{line}</Text>
                    </VStack>
                  </HStack>
                </SwiftCard>
                <Text modifiers={[swiftFont('display', 64), foregroundStyle(j.goldFaint), offset({ x: 8, y: 22 })]}>{String(item.chapter.id)}</Text>
              </ZStack>
            );
          })}
        </HStack>
      </ScrollView>
    </VStack>
  );
}

import { HStack, ScrollView, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { SwiftGlassCard, SwiftNumberMark, swiftFont } from '../../ui/swift';

export type ContinueItem = { chapter: Chapter; verse: number; when: string };

/** "Continue reading": recent surahs as compact, horizontally scrolling glass pills. */
export function ContinueSwift({ items, onOpen }: { items: ContinueItem[]; onOpen: (item: ContinueItem) => void }) {
  const j = useJariya();
  if (items.length === 0) return null;
  return (
    <VStack alignment="leading" spacing={8}>
      <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.soft)]}>{copy.continueReading}</Text>
      <SwiftGlassCard radius={20} testID="recent-pages-card">
        <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>{`Recent pages (${items.length})`}</Text>
        <ScrollView axes="horizontal" showsIndicators={false}>
          <HStack spacing={8}>
            {items.map((item) => (
              <SwiftGlassCard
                key={item.chapter.id}
                compact
                hug
                radius={16}
                onPress={() => onOpen(item)}
                label={`${item.chapter.nameSimple}, ${item.when}`}
                testID="recent-page-pill"
              >
                <HStack spacing={8} alignment="center">
                  <SwiftNumberMark n={item.chapter.id} size={26} />
                  <VStack alignment="leading" spacing={2}>
                    <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.ink)]}>{item.chapter.nameSimple}</Text>
                    <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{item.when}</Text>
                  </VStack>
                </HStack>
              </SwiftGlassCard>
            ))}
          </HStack>
        </ScrollView>
      </SwiftGlassCard>
    </VStack>
  );
}

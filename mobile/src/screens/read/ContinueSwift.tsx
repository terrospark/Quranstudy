import { HStack, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle, font } from '@expo/ui/swift-ui/modifiers';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { HeroBackdrop } from '../../features/today/HeroBackdrop';
import { heroColours } from '../../features/today/heroColours';
import { useJariya } from '../../theme/theme';
import { SwiftCard, swiftFont } from '../../ui/swift';

export type ContinueItem = { chapter: Chapter; verse: number; when: string };

/**
 * "Continue reading", as the prototype draws it: one filled card for the latest read, saying the
 * ayah it opens on, with the surah's Arabic name. Older reads are the rows in the list below.
 */
export function ContinueSwift({ items, onOpen }: { items: ContinueItem[]; onOpen: (item: ContinueItem) => void }) {
  const j = useJariya();
  const item = items[0];
  if (!item) return null;
  const hero = heroColours(j);
  const line = copy.continueFromVerse(item.verse);
  return (
    <SwiftCard tint={hero.fill} onPress={() => onOpen(item)} label={`${line}, ${item.chapter.nameSimple}`}
      testID="continue-card"
      backdrop={
        <RNHostView>
          <HeroBackdrop fill={hero.fill} ink={hero.ink} metal={j.gold} />
        </RNHostView>
      }
    >
      <HStack spacing={14} alignment="center">
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(hero.ink)]}>{line}</Text>
          <Text modifiers={[swiftFont('display', 18), foregroundStyle(hero.ink)]}>{item.chapter.nameSimple}</Text>
        </VStack>
        <Text modifiers={[font({ family: 'AmiriQuran-Regular', size: 24 }), foregroundStyle(hero.ink)]}>{item.chapter.nameArabic}</Text>
      </HStack>
    </SwiftCard>
  );
}

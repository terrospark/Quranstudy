import { HStack, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, accessibilityElement, accessibilityLabel, background, clipShape, foregroundStyle, frame, lineLimit, minimumScaleFactor, padding } from '@expo/ui/swift-ui/modifiers';
import type { ReadingStats } from '../../api/types';
import { TOTAL_AYAT } from '../../api/types';
import { copy } from '../../copy';
import { KhatmahRingSwift, useKhatmah } from '../../features/progress/KhatmahRing';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { useJariya } from '../../theme/theme';
import { SwiftCard, swiftFont } from '../../ui/swift';

function Tile({ value, caption }: { value: string; caption: string }) {
  const j = useJariya();
  return (
    <VStack
      spacing={2}
      alignment="center"
      modifiers={[
        frame({ maxWidth: Infinity }),
        padding({ horizontal: 8, vertical: 12 }),
        background(j.tintFill),
        clipShape('roundedRectangle', 16),
        accessibilityElement('ignore'),
        accessibilityLabel(`${caption}: ${value}`),
      ]}
    >
      <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.tintInk), lineLimit(1), minimumScaleFactor(0.7)]}>{value}</Text>
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft), lineLimit(1), minimumScaleFactor(0.7)]}>{caption}</Text>
    </VStack>
  );
}

/** The khatmah card on Read in SwiftUI, the twin of KhatmahCard. Only shown once real stats load. */
export function KhatmahCardSwift({ stats }: { stats: ReadingStats }) {
  const j = useJariya();
  const k = useKhatmah(stats.chapters);
  return (
    <SwiftCard testID="khatmah-card">
      <HStack spacing={16} alignment="center">
        <KhatmahRingSwift chapters={stats.chapters} size={128} compact />
        <VStack spacing={4} alignment="leading" modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.khatmahTitle}</Text>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.ink)]}>{copy.khatmahRead(k.read)}</Text>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{copy.khatmahRemaining(k.remaining)}</Text>
        </VStack>
      </HStack>
      <HStack spacing={8}>
        <Tile value={formatCompact(stats.ayatRead)} caption={copy.statAyat} />
        <Tile value={formatDuration(stats.seconds)} caption={copy.statTime} />
        <Tile value={formatPercent(stats.ayatRead, TOTAL_AYAT)} caption={copy.statCompleted} />
      </HStack>
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.khatmahEstimate}</Text>
    </SwiftCard>
  );
}

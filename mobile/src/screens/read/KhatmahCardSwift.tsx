import { HStack, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, accessibilityElement, accessibilityLabel, background, clipShape, foregroundStyle, frame, lineLimit, minimumScaleFactor, padding } from '@expo/ui/swift-ui/modifiers';
import type { ReadingStats } from '../../api/types';
import { TOTAL_AYAT } from '../../api/types';
import { copy } from '../../copy';
import { KhatmahRingSwift, useKhatmah, useRingColors } from '../../features/progress/KhatmahRing';
import { KhatmahStrand } from '../../features/progress/KhatmahStrand';
import { COMPACT_RING } from '../../features/read/KhatmahCard';
import { useStudyPrefs } from '../../features/settings/studyPrefs';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { useJariya } from '../../theme/theme';
import { SwiftCard, SwiftRNHostView, swiftFont } from '../../ui/swift';

function Tile({ value, caption }: { value: string; caption: string }) {
  const j = useJariya();
  return (
    <VStack
      spacing={2}
      alignment="center"
      modifiers={[
        frame({ maxWidth: Infinity }),
        padding({ horizontal: 8, vertical: 8 }),
        background(j.tintFill),
        clipShape('roundedRectangle', 14),
        accessibilityElement('ignore'),
        accessibilityLabel(`${caption}: ${value}`),
      ]}
    >
      <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.tintInk), lineLimit(1), minimumScaleFactor(0.7)]}>{value}</Text>
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft), lineLimit(1), minimumScaleFactor(0.7)]}>{caption}</Text>
    </VStack>
  );
}

/** The khatmah card on Read in SwiftUI, the twin of KhatmahCard: small, drawn the way Customise says. */
export function KhatmahCardSwift({ stats }: { stats: ReadingStats }) {
  const j = useJariya();
  const k = useKhatmah(stats.chapters);
  const colors = useRingColors();
  const style = useStudyPrefs((s) => s.khatmahStyle);
  const details = useStudyPrefs((s) => s.khatmahDetails);
  const percent = formatPercent(stats.ayatRead, TOTAL_AYAT);

  const words = (
    <VStack spacing={2} alignment="leading" modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
      <HStack spacing={8}>
        <Text modifiers={[swiftFont('display', 16), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.khatmahTitle}</Text>
        <Text modifiers={[frame({ maxWidth: Infinity, alignment: 'trailing' }), swiftFont('uiSemiBold', 13), foregroundStyle(j.goldText)]}>{percent}</Text>
      </HStack>
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft)]}>
        {`${copy.khatmahRead(k.read)} · ${copy.khatmahRemaining(k.remaining)}`}
      </Text>
    </VStack>
  );

  return (
    <SwiftCard testID="khatmah-card">
      {style === 'ring' ? (
        <HStack spacing={12} alignment="center">
          <KhatmahRingSwift chapters={stats.chapters} size={COMPACT_RING} compact caption="" />
          {words}
        </HStack>
      ) : (
        <VStack spacing={8} alignment="leading">
          {words}
          <SwiftRNHostView>
            <KhatmahStrand juz={k.juz} variant={style} colors={colors} label={k.label} />
          </SwiftRNHostView>
        </VStack>
      )}
      {details ? (
        <VStack spacing={8} alignment="leading">
          <HStack spacing={8}>
            <Tile value={formatCompact(stats.ayatRead)} caption={copy.statAyat} />
            <Tile value={formatDuration(stats.seconds)} caption={copy.statTime} />
            <Tile value={percent} caption={copy.statCompleted} />
          </HStack>
          <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.khatmahEstimate}</Text>
        </VStack>
      ) : null}
    </SwiftCard>
  );
}

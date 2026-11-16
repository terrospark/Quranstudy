import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { StarBadgeSwift } from '../../../screens/read/ContinueSwift';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftIconButton, SwiftPage, SwiftStepper, swiftFont } from '../../../ui/swift';
import { relativeDay } from '../../read/relativeDay';
import { useWordsBySurah } from '../useWordsBySurah';

/** Choose a surah to practise, from a recent reading or a custom range, in SwiftUI (spec §6.5). */
export function WordsBySurahSwift() {
  const j = useJariya();
  const w = useWordsBySurah();
  const { custom } = w;
  return (
    <SwiftPage
      testID="words-by-surah-swift"
      leading={<SwiftIconButton hitArea systemImage="chevron.left" label={copy.readerBack} onPress={w.back} />}
      footer={<SwiftButton label={copy.startPractice} variant={w.canStart ? 'filled' : 'outlined'} disabled={!w.canStart} onPress={w.start} />}
    >
      <Text modifiers={[swiftFont('display', 24), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.wordsBySurah}</Text>
      <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>{copy.wordsBySurahIntro}</Text>

      {w.recents.length > 0 ? (
        <>
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.recentReadingsLabel}</Text>
          {w.recents.map((r) => {
            const line = `${copy.versesRange(1, r.read.lastVerse)} · ${relativeDay(r.read.lastDate)}`;
            return (
              <SwiftCard key={r.read.chapter} compact selected={r.selected} onPress={r.choose} label={`${r.name}, ${line}`}>
                <HStack spacing={14} alignment="center">
                  <StarBadgeSwift n={r.read.chapter} size={34} />
                  <VStack alignment="leading" spacing={2}>
                    <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{r.name}</Text>
                    <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{line}</Text>
                  </VStack>
                  <Spacer />
                </HStack>
              </SwiftCard>
            );
          })}
        </>
      ) : null}

      <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.customRangeLabel}</Text>
      <SwiftCard compact>
        <SwiftStepper label={copy.practiceSurahLabel} value={custom.chapter} min={1} max={114} onChange={custom.setChapter} />
        <SwiftStepper label={copy.fromAyah} value={custom.from} min={1} max={custom.versesCount} onChange={custom.setFrom} />
        <SwiftStepper label={copy.toAyah} value={custom.to} min={custom.from} max={custom.versesCount} onChange={custom.setTo} />
      </SwiftCard>
    </SwiftPage>
  );
}

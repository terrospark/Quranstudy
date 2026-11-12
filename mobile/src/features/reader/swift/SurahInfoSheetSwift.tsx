import { Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, frame } from '@expo/ui/swift-ui/modifiers';
import { useChapters } from '../../../api/queries';
import { useJariya } from '../../../theme/theme';
import { SwiftSheet, swiftFont } from '../../../ui/swift';

/** The surah's names, how many verses it has and where it was revealed, in SwiftUI. */
export function SurahInfoSheetSwift({ chapterId }: { chapterId: number }) {
  const j = useJariya();
  const chapter = useChapters().data?.find((c) => c.id === chapterId);
  return (
    <SwiftSheet testID="info-sheet-swift">
      {chapter ? (
        <>
          <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{chapter.nameSimple}</Text>
          <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.soft)]}>{chapter.translatedName}</Text>
          <Text modifiers={[font({ family: 'NotoKufiArabic-SemiBold', size: 28 }), foregroundStyle(j.ink), frame({ maxWidth: Infinity, alignment: 'center' })]}>
            {chapter.nameArabic}
          </Text>
          <VStack alignment="leading" spacing={4}>
            <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{`${chapter.versesCount} verses`}</Text>
            <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.muted)]}>{chapter.revelationPlace === 'madinah' ? 'Madinah' : 'Makkah'}</Text>
          </VStack>
        </>
      ) : null}
    </SwiftSheet>
  );
}

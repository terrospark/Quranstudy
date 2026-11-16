import { RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useChapters } from '../../../api/queries';
import { useJariya } from '../../../theme/theme';
import { AccessibleText } from '../../../ui/AccessibleText';
import { SwiftError, SwiftSheet, swiftFont } from '../../../ui/swift';
import { copy } from '../../../copy';

/** The surah's names, how many verses it has and where it was revealed, in SwiftUI. */
export function SurahInfoSheetSwift({ chapterId }: { chapterId: number }) {
  const j = useJariya();
  const chapters = useChapters();
  const chapter = chapters.data?.find((c) => c.id === chapterId);
  return (
    <SwiftSheet testID="info-sheet-swift">
      {!chapter && chapters.error ? <SwiftError error={chapters.error} message={copy.errorSurah} onRetry={() => void chapters.refetch()} /> : null}
      {chapter ? (
        <>
          <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{chapter.nameSimple}</Text>
          <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.soft)]}>{chapter.translatedName}</Text>
          <RNHostView matchContents>
            <AccessibleText accessibilityLanguage="ar" style={{ fontFamily: 'NotoKufiArabic-SemiBold', fontSize: 28, color: j.ink, textAlign: 'center', writingDirection: 'rtl' }}>
              {chapter.nameArabic}
            </AccessibleText>
          </RNHostView>
          <VStack alignment="leading" spacing={4}>
            <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{`${chapter.versesCount} verses`}</Text>
            <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.muted)]}>{chapter.revelationPlace === 'madinah' ? 'Madinah' : 'Makkah'}</Text>
          </VStack>
        </>
      ) : null}
    </SwiftSheet>
  );
}

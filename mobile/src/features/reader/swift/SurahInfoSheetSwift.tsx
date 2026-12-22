import { RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useChapters } from '../../../api/queries';
import { useJariya } from '../../../theme/theme';
import { AccessibleText } from '../../../ui/AccessibleText';
import { SwiftButton, SwiftError, SwiftSheet, swiftFont } from '../../../ui/swift';
import { useStartPortionHere } from '../../river/useStartPortionHere';
import { copy } from '../../../copy';
import { t } from '../../../i18n/store';
import { surahFacts } from '../text/readerWords';

/** The surah's names, how many verses it has and where it was revealed, in SwiftUI. */
export function SurahInfoSheetSwift({ chapterId }: { chapterId: number }) {
  const j = useJariya();
  const chapters = useChapters();
  const chapter = chapters.data?.find((c) => c.id === chapterId);
  const portion = useStartPortionHere(chapterId);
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
            <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{t('memPlan.ayatCount', { n: chapter.versesCount })}</Text>
            <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.muted)]}>{surahFacts(chapter.revelationPlace === 'madinah' ? 'madinah' : 'makkah')}</Text>
          </VStack>
          {portion ? (
            <SwiftButton variant={portion.done ? 'plain' : 'tinted'} label={portion.label} disabled={portion.done} onPress={portion.start} />
          ) : null}
        </>
      ) : null}
    </SwiftSheet>
  );
}

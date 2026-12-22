import { ScrollView, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useChapters } from '../../api/queries';
import { useJariya } from '../../theme/theme';
import { sheet } from './sheetStyles';
import { ErrorCard } from '../../ui/ErrorCard';
import { copy } from '../../copy';
import { t } from '../../i18n/store';
import { surahFacts } from './text/readerWords';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { useStartPortionHere } from '../river/useStartPortionHere';

/** The surah's names, how many verses it has and where it was revealed. */
export function SurahInfoSheet({ chapterId }: { chapterId: number }) {
  const j = useJariya();
  const chapters = useChapters();
  const chapter = chapters.data?.find((c) => c.id === chapterId);
  const portion = useStartPortionHere(chapterId);
  if (!chapter) return <ScrollView contentContainerStyle={sheet.body}>{chapters.error ? <ErrorCard error={chapters.error} message={copy.errorSurah} onRetry={() => void chapters.refetch()} /> : null}</ScrollView>;
  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>{chapter.nameSimple}</Text>
      <Text style={[sheet.rowText, { color: j.soft, flex: 0 }]}>{chapter.translatedName}</Text>
      <Text accessibilityLanguage="ar" style={{ fontFamily: 'NotoKufiArabic-SemiBold', fontSize: 28, color: j.ink, textAlign: 'center', writingDirection: 'rtl' }}>{chapter.nameArabic}</Text>
      <View style={{ gap: 4 }}>
        <Text style={[sheet.rowText, { color: j.ink, flex: 0 }]}>{t('memPlan.ayatCount', { n: chapter.versesCount })}</Text>
        <Text style={[sheet.rowText, { color: j.muted, flex: 0 }]}>{surahFacts(chapter.revelationPlace === 'madinah' ? 'madinah' : 'makkah')}</Text>
      </View>
      {portion ? (
        <ActionButton variant={portion.done ? 'plain' : 'tinted'} label={portion.label} disabled={portion.done} onPress={portion.start} />
      ) : null}
    </ScrollView>
  );
}

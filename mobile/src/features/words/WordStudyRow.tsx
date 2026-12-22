import { QuranText } from '../../ui/QuranText';
import { router } from '../../navigation/router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { LemmaOccurrence } from '../../api/roots';
import { copy } from '../../copy';
import { t } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { Shimmer } from '../../ui/Shimmer';
import { verseHighlight } from '../reader/highlight';
import { useReaderSettings } from '../reader/readerSettings';
import { useVerseAlone } from '../reader/useVerse';
import { translationForDisplay } from '../reader/VerseTile';

/**
 * One use of the word: the ayah key, the word in the Quran font (tinted, static), its gloss and the
 * ayah's translation from the reader's cached chapter. Tapping opens the reader at that ayah.
 */
export const WordStudyRow = memo(function WordStudyRow({ occurrence }: { occurrence: LemmaOccurrence }) {
  const j = useJariya();
  const hl = verseHighlight(j);
  const verseKey = `${occurrence.chapter}:${occurrence.verse}`;
  const { verse, error, refetch } = useVerseAlone(verseKey);
  const translationId = useReaderSettings((s) => s.translationId);
  const picked = verse?.translations.find((t) => t.resourceId === translationId) ?? verse?.translations[0];
  const translation = picked ? translationForDisplay(picked.text) : occurrence.translation;
  const failed = !verse && !!error;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('tafsirAyah', { key: verseKey })}
      onPress={() =>
        failed ? void refetch() : router.push(`/reader/${occurrence.chapter}?verse=${occurrence.verse}`)
      }
      style={[styles.row, { borderColor: j.outline }]}
    >
      <View style={styles.top}>
        <Text style={[styles.key, { color: j.muted }]}>{verseKey}</Text>
        <QuranText accessibilityLanguage="ar" style={[styles.word, { color: j.ink, backgroundColor: hl.word }]}>{occurrence.word}</QuranText>
      </View>
      {occurrence.gloss ? <Text style={[styles.gloss, { color: j.ink }]}>{occurrence.gloss}</Text> : null}
      {failed ? (
        <Text style={[styles.text, { color: j.soft }]}>{copy.ayahLoadFailed}</Text>
      ) : translation ? (
        <Text style={[styles.text, { color: j.soft }]}>{translation}</Text>
      ) : (
        <Shimmer width="100%" height={20} radius={8} />
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { minHeight: 56, paddingVertical: 10, paddingHorizontal: 20, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  key: { fontFamily: 'Inter-Medium', fontSize: 13 },
  word: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 48, borderRadius: 8, paddingHorizontal: 6, writingDirection: 'rtl' },
  gloss: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  text: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});

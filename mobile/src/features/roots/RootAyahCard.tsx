import { QuranText } from '../../ui/QuranText';
import { router } from '../../navigation/router';
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { contrast } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { quranLtr } from '../../ui/quranDirection';
import { Shimmer } from '../../ui/Shimmer';
import { useVerseAlone } from '../reader/useVerse';
import { rootText } from './rootText';

/** Translation text can carry footnote markup such as `<sup foot_note=1>1</sup>`; hide it (as the reader does). */
const plain = (html: string) => html.replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, '');

interface Props {
  verseKey: string;
  /** Surah name and ayah, as the card's first line: "Al-Baqarah 2:153". */
  place: string;
  /** Word locations of the root in this ayah; they are marked. */
  locations: string[];
}

/** One ayah of the root as a flat card: where it is, the ayah with the root's words marked, its meaning. */
export const RootAyahCard = memo(function RootAyahCard({ verseKey, place, locations }: Props) {
  const j = useJariya();
  const { verse, error, refetch } = useVerseAlone(verseKey);
  const [chapter = '', verseNumber = ''] = verseKey.split(':');
  const marked = useMemo(() => new Set(locations), [locations]);
  const failed = !verse && !!error;
  const meaning = verse ? plain(verse.translations[0]?.text ?? '').trim() : '';
  // The mark is the accent on the gold tint where that reads; a theme where it does not keeps its ink.
  const markInk = contrast(j.accent, j.goldFaint) >= 4.5 ? j.accent : j.ink;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[place, failed ? copy.ayahLoadFailed : meaning].filter(Boolean).join(', ')}
      accessibilityHint={failed ? undefined : rootText.openInReader}
      onPress={() => (failed ? refetch() : router.push(`/reader/${chapter}?verse=${verseNumber}`))}
      style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]}
    >
      <Text style={[styles.place, { color: j.muted }]}>{place}</Text>
      {failed ? (
        <Text style={[styles.meaning, { color: j.soft }]}>{copy.ayahLoadFailed}</Text>
      ) : verse ? (
        <>
          <View style={styles.words}>
            {verse.words
              .filter((w) => w.charType === 'word')
              .map((w) => (
                <QuranText
                  key={w.location}
                  accessibilityLanguage="ar"
                  style={[
                    styles.word,
                    { color: j.ink },
                    marked.has(w.location) && { color: markInk, backgroundColor: j.goldFaint },
                  ]}
                >
                  {w.textUthmani}
                </QuranText>
              ))}
          </View>
          {meaning ? <Text style={[styles.meaning, { color: j.ink }]}>{meaning}</Text> : null}
        </>
      ) : (
        <Shimmer width="100%" height={72} radius={12} />
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    minHeight: 56,
    borderRadius: 24,
    borderWidth: 1,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  place: { fontFamily: 'Inter-Regular', fontSize: 13 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: 6 },
  word: {
    fontFamily: 'AmiriQuran',
    fontSize: 24,
    lineHeight: 48,
    borderRadius: 8,
    paddingHorizontal: 2,
    writingDirection: 'rtl',
  },
  meaning: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
});

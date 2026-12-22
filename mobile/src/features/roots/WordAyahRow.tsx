import { QuranText } from '../../ui/QuranText';
import { arabicLineHeight } from '../../theme/arabicLine';
import { router } from '../../navigation/router';
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { quranLtr } from '../../ui/quranDirection';
import { Shimmer } from '../../ui/Shimmer';
import { verseHighlight } from '../reader/highlight';
import { useVerseAlone } from '../reader/useVerse';
import { wordPageText } from './wordPageText';

interface Props {
  verseKey: string;
  locations: string[];
  accessibilityLabel?: string;
}

/** A lemma occurrence card that shares the reader's cached verse and static word highlighting. */
export const WordAyahRow = memo(function WordAyahRow({ verseKey, locations, accessibilityLabel }: Props) {
  const j = useJariya();
  const { verse, error, refetch } = useVerseAlone(verseKey);
  const [chapter = '', verseNumber = ''] = verseKey.split(':');
  const highlight = verseHighlight(j);
  const matches = useMemo(() => new Set(locations), [locations]);
  const failed = !verse && !!error;

  return (
    <Glass style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? wordPageText('wordHighlighted', { key: verseKey })}
        onPress={() =>
          failed ? void refetch() : router.push(`/reader/${chapter}?verse=${verseNumber}`)
        }
        style={styles.pressable}
      >
        <View style={[styles.refPill, { backgroundColor: j.goldFaint }]}>
          <Text style={[styles.reference, { color: j.muted }]}>{verseKey}</Text>
        </View>
        {failed ? (
          <Text style={[styles.failed, { color: j.soft }]}>{copy.ayahLoadFailed}</Text>
        ) : verse ? (
          <View style={styles.words}>
            {verse.words
              .filter((word) => word.charType === 'word')
              .map((word) => (
                <QuranText
                  key={word.location}
                  accessibilityLanguage="ar"
                  style={[
                    styles.word,
                    { color: j.ink },
                    matches.has(word.location) && { backgroundColor: highlight.word },
                  ]}
                >
                  {word.textUthmani}
                </QuranText>
              ))}
          </View>
        ) : (
          <View style={styles.loading}>
            <Shimmer width="100%" height={44} radius={10} />
          </View>
        )}
      </Pressable>
    </Glass>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: 16, overflow: 'hidden' },
  pressable: { minHeight: 72, gap: 8, padding: 12, justifyContent: 'center' },
  refPill: { minHeight: 28, alignSelf: 'flex-start', justifyContent: 'center', borderRadius: 14, paddingHorizontal: 10 },
  reference: { fontFamily: 'Inter-Medium', fontSize: 13 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: 8, rowGap: 2 },
  word: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: arabicLineHeight(24), borderRadius: 8, paddingHorizontal: 2, writingDirection: 'rtl' },
  failed: { fontFamily: 'Inter-Regular', fontSize: 14 },
  loading: { minHeight: 44, justifyContent: 'center' },
});

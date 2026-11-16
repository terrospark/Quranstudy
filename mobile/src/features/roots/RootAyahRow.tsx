import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Shimmer } from '../../ui/Shimmer';
import { verseHighlight } from '../reader/highlight';
import { useVerse } from '../reader/useVerse';

interface Props {
  /** The word of the root, 'chapter:verse:position'. */
  location: string;
  verseKey: string;
}

/**
 * One ayah where the root appears: the verse in Arabic with the root's word tinted (a static
 * background; the Quran text itself never animates). The verse comes from the reader's cached
 * chapter query, so only rows that are on screen cause a fetch.
 */
export const RootAyahRow = memo(function RootAyahRow({ location, verseKey }: Props) {
  const j = useJariya();
  const { verse, error, refetch } = useVerse(verseKey);
  const [chapter = '', verseNumber = ''] = verseKey.split(':');
  const hl = verseHighlight(j);
  // Shimmer means loading; when the chapter failed, say so and let a tap try again.
  const failed = !verse && !!error;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ayah ${verseKey}`}
      onPress={() => (failed ? void refetch() : router.push(`/reader/${chapter}?verse=${verseNumber}`))}
      style={[styles.row, { borderColor: j.outline }]}
    >
      <Text style={[styles.key, { color: j.muted }]}>{verseKey}</Text>
      {failed ? (
        <Text style={[styles.failed, { color: j.soft }]}>{copy.ayahLoadFailed}</Text>
      ) : verse ? (
        <View style={styles.words}>
          {verse.words
            .filter((w) => w.charType === 'word')
            .map((w) => (
              <Text
                key={w.location}
                accessibilityLanguage="ar"
                style={[
                  styles.word,
                  { color: j.ink },
                  w.location === location && { backgroundColor: hl.word },
                ]}
              >
                {w.textUthmani}
              </Text>
            ))}
        </View>
      ) : (
        <View style={styles.words}>
          <Shimmer width="100%" height={44} radius={10} />
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 20,
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  failed: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  key: { fontFamily: 'Inter-Medium', fontSize: 13 },
  words: { flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: 8 },
  word: {
    fontFamily: 'AmiriQuran',
    fontSize: 24,
    lineHeight: 48,
    borderRadius: 8,
    paddingHorizontal: 2,
    writingDirection: 'rtl',
  },
});

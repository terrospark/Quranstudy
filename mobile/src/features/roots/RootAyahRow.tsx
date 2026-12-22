import { QuranText } from '../../ui/QuranText';
import { router } from '../../navigation/router';
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { quranLtr } from '../../ui/quranDirection';
import { Shimmer } from '../../ui/Shimmer';
import { verseHighlight } from '../reader/highlight';
import { useVerseAlone } from '../reader/useVerse';
import { wordPageText } from './wordPageText';

interface Props {
  /** All matching words in this ayah, each 'chapter:verse:position'. */
  locations?: string[];
  /** Backward-compatible single matching word. */
  location?: string;
  verseKey: string;
  /** Override the root-specific label when this row is reused in another context. */
  accessibilityLabel?: string;
}

/**
 * One ayah where the root appears: the verse in Arabic with matching words tinted (a static
 * background; the Quran text itself never animates). The verse comes from the reader's cached
 * chapter query, so only rows that are on screen cause a fetch.
 */
export const RootAyahRow = memo(function RootAyahRow({
  locations: providedLocations,
  location,
  verseKey,
  accessibilityLabel: providedAccessibilityLabel,
}: Props) {
  const j = useJariya();
  const { verse, error, refetch } = useVerseAlone(verseKey);
  const [chapter = '', verseNumber = ''] = verseKey.split(':');
  const hl = verseHighlight(j);
  const locations = useMemo(() => providedLocations ?? (location ? [location] : []), [location, providedLocations]);
  const matches = useMemo(() => new Set(locations), [locations]);
  const accessibilityLabel = providedAccessibilityLabel ?? wordPageText('rootHighlighted', { key: verseKey, n: Math.max(1, locations.length) });
  // Shimmer means loading; when the chapter failed, say so and let a tap try again.
  const failed = !verse && !!error;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => (failed ? void refetch() : router.push(`/reader/${chapter}?verse=${verseNumber}`))}
      style={[styles.row, { borderColor: j.outline }]}
    >
      <View style={[styles.refPill, { backgroundColor: j.track }]}>
        <Text style={[styles.key, { color: j.muted }]}>{verseKey}</Text>
      </View>
      {failed ? (
        <Text style={[styles.failed, { color: j.soft }]}>{copy.ayahLoadFailed}</Text>
      ) : verse ? (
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
                  matches.has(w.location) && { backgroundColor: hl.word },
                ]}
              >
                {w.textUthmani}
              </QuranText>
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
    paddingHorizontal: 4,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  refPill: {
    minHeight: 28,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    borderRadius: 14,
    paddingHorizontal: 10,
  },
  failed: { fontFamily: 'Inter-Regular', fontSize: 14 },
  key: { fontFamily: 'Inter-Medium', fontSize: 13 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: 8 },
  word: {
    fontFamily: 'AmiriQuran',
    fontSize: 24,
    borderRadius: 8,
    paddingHorizontal: 2,
    writingDirection: 'rtl',
  },
});

import { router } from '../../navigation/router';
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { copy } from '../../copy';
import { contrast } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Shimmer } from '../../ui/Shimmer';
import { useVerseAlone } from '../reader/useVerse';
import { MushafAyah, wordsOnly } from '../teacher/MushafAyah';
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
  const failed = !verse && !!error;
  const meaning = verse ? plain(verse.translations[0]?.text ?? '').trim() : '';
  // The mark is the accent on the gold tint where that reads; a theme where it does not keeps its ink.
  const markInk = contrast(j.accent, j.goldFaint) >= 4.5 ? j.accent : j.ink;
  const tinted = useMemo(() => ({ locations, color: j.goldFaint, ink: markInk }), [locations, j.goldFaint, markInk]);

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
          <MushafAyah verse={wordsOnly(verse)} size={24} align="start" tinted={tinted} />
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
  meaning: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
});

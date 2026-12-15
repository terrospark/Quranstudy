import { QuranText } from '../../ui/QuranText';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useRoot } from '../../api/roots';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as typeTokens } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { rootSummary } from './rootSummary';
import { chapterOfPath, useRootOfTheDayCard } from './useRootOfTheDayCard';

export { chapterOfPath };

/**
 * The heading of the row: "11 words in 10 ayat", counted from the root's own record. Until that
 * has loaded (or if it cannot be had) the row carries the root's meaning instead, never a guess.
 */
export function useRootOfTheDayLine(letters: string, meaning: string): string {
  const detail = useRoot(letters.replace(/\s/g, '')).data;
  if (!detail) return meaning;
  const { words, ayat } = rootSummary(detail);
  return words > 0 && ayat > 0 ? copy.rootWordsInAyat(words, ayat) : meaning;
}

/** The root's letters in the board's tint box; both renderers draw this one. */
export function RootLettersBox({ letters }: { letters: string }) {
  const j = useJariya();
  return (
    <View style={[styles.box, { backgroundColor: j.tintFill }]}>
      <QuranText accessibilityLanguage="ar" numberOfLines={1} style={[styles.letters, { color: j.tintInk }]}>{letters}</QuranText>
    </View>
  );
}

/**
 * One root a day, picked by the server from the surah being read, as the board's compact row: the
 * letters in a tint box, the label, how often the root appears, a chevron. It is a teaser, so any
 * failure (or roots not being imported yet) simply hides it: Today already has its own retry card.
 */
export function RootOfTheDayCard() {
  const j = useJariya();
  const card = useRootOfTheDayCard();
  const ready = card.status === 'ready';
  const line = useRootOfTheDayLine(ready ? card.letters : '', ready ? card.meaning : '');

  if (card.status === 'hidden') return null;
  if (card.status === 'loading') {
    return (
      <View style={styles.pad}>
        <Shimmer testID="root-of-the-day-loading" width="100%" height={92} radius={24} />
      </View>
    );
  }
  return (
    <Pressable
      testID="root-of-the-day"
      accessibilityRole="button"
      accessibilityLabel={line && line !== card.meaning ? `${card.a11yLabel}, ${line}` : card.a11yLabel}
      onPress={card.open}
      style={({ pressed }) => [styles.pad, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <RootLettersBox letters={card.letters} />
        <View style={styles.texts}>
          <Text style={[styles.label, { color: j.muted }]}>{copy.rootOfTheDay}</Text>
          {line !== '' ? <Text style={[styles.title, { color: j.ink }]}>{line}</Text> : null}
        </View>
        <Icon name="chevron" color={j.muted} size={20} />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  pressed: { opacity: 0.78 },
  card: { padding: 16, gap: 14, flexDirection: 'row', alignItems: 'center' },
  box: { minWidth: 84, height: 60, paddingHorizontal: 10, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  // Amiri Quran carries tall marks: the line height is generous and the box clips nothing.
  letters: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: 48, textAlign: 'center', writingDirection: 'rtl' },
  texts: { flex: 1, gap: 2 },
  label: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  title: { fontFamily: typeTokens.display, fontSize: 17, lineHeight: 21 },
});

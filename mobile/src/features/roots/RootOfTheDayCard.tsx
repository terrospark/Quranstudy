import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { useRootOfTheDayCard } from './useRootOfTheDayCard';

/** The surah of the saved reading place, or null when there is none. */
export function chapterOfPath(path: string | null): number | null {
  const m = /^\/reader\/(\d{1,3})(?:\D|$)/.exec(path ?? '');
  return m ? Number(m[1]) : null;
}

/**
 * One root a day, picked by the server from the surah being read. The card is a teaser, so any
 * failure (or roots not being imported yet) simply hides it: Today already has its own retry card.
 */
export function RootOfTheDayCard() {
  const j = useJariya();
  const card = useRootOfTheDayCard();

  if (card.status === 'hidden') return null;
  if (card.status === 'loading') {
    return (
      <View style={styles.pad}>
        <Shimmer testID="root-of-the-day-loading" width="100%" height={132} radius={24} />
      </View>
    );
  }
  const { letters, meaning, words } = card;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={card.a11yLabel} onPress={card.open} style={styles.pad}>
      <Glass kind="card" radius={24} style={styles.card}>
        <Text style={[styles.label, { color: j.soft }]}>{copy.rootOfTheDay}</Text>
        <Text accessibilityLanguage="ar" style={[styles.letters, { color: j.ink }]}>{letters}</Text>
        {meaning !== '' && <Text style={[styles.meaning, { color: j.ink }]}>{meaning}</Text>}
        {words !== '' && <Text accessibilityLanguage="ar" style={[styles.words, { color: j.muted }]}>{words}</Text>}
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { padding: 20, gap: 6 },
  label: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  letters: {
    fontFamily: 'AmiriQuran',
    fontSize: 40,
    lineHeight: 80,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  meaning: { fontFamily: 'Sora-SemiBold', fontSize: 18, textAlign: 'center' },
  words: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

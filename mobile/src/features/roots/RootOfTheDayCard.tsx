import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { chapterOfPath, useRootOfTheDayCard } from './useRootOfTheDayCard';

export { chapterOfPath };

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
    <Pressable
      testID="root-of-the-day"
      accessibilityRole="button"
      accessibilityLabel={card.a11yLabel}
      onPress={card.open}
      style={({ pressed }) => [styles.pad, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={[styles.label, { color: j.ink }]}>{copy.rootOfTheDay}</Text>
          <Text style={[styles.explore, { color: j.accent }]}>{copy.explore}</Text>
        </View>
        <View
          style={[
            styles.medallion,
            { backgroundColor: withAlpha(j.accent, 0.08), borderColor: withAlpha(j.accent, 0.22) },
          ]}
        >
          <Text accessibilityLanguage="ar" style={[styles.letters, { color: j.ink }]}>{letters}</Text>
        </View>
        {meaning !== '' && <Text style={[styles.meaning, { color: j.ink }]}>{meaning}</Text>}
        {words !== '' && <Text accessibilityLanguage="ar" style={[styles.words, { color: j.muted }]}>{words}</Text>}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  card: { padding: 20, gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: {
    fontFamily: 'Fraunces-SemiBold',
    fontSize: 18,
  },
  explore: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  medallion: {
    alignSelf: 'center',
    paddingHorizontal: 28,
    paddingVertical: 4,
    borderRadius: 18,
    borderWidth: 1,
    marginVertical: 2,
  },
  letters: {
    fontFamily: 'AmiriQuran',
    fontSize: 40,
    lineHeight: 76,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  meaning: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, textAlign: 'center' },
  words: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

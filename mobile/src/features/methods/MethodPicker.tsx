import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useVerses } from '../../api/queries';
import type { Verse } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { MAX_PASSAGE_AYAT } from '../recite/recitePassage';
import { METHOD_SIZE, type MethodId } from './methods';

const METHODS: { id: MethodId; name: () => string; about: () => string }[] = [
  { id: 'threeByThree', name: () => copy.methodThreeByThree, about: () => copy.methodThreeByThreeAbout },
  { id: 'kuttab', name: () => copy.methodKuttab, about: () => copy.methodKuttabAbout },
  { id: 'counter', name: () => copy.methodCounter, about: () => copy.methodCounterAbout },
];

/**
 * The verse keys of a portion of one surah, in mushaf order. With `to`, the ayat from..to (at most
 * ten, and not past the surah's end); without it, the method's size from `from`, shorter near the end.
 */
export function portionKeys(verses: readonly Verse[], from: number, to: number | null, method: MethodId): string[] {
  const inSurah = verses.filter((v) => v.verseNumber >= from).sort((a, b) => a.verseNumber - b.verseNumber);
  if (to === null) return inSurah.slice(0, METHOD_SIZE[method]).map((v) => v.verseKey);
  const last = Math.min(Math.max(to, from), from + MAX_PASSAGE_AYAT - 1);
  return inSurah.filter((v) => v.verseNumber <= last).map((v) => v.verseKey);
}

/** Three ways to learn the ayat from `from` (to `to`, when given); picking one hands back its ayat. */
export function MethodPicker({
  chapter,
  from,
  to = null,
  onPick,
}: {
  chapter: number;
  from: number;
  to?: number | null;
  onPick: (method: MethodId, verseKeys: string[]) => void;
}) {
  const j = useJariya();
  const verses = useVerses(chapter);
  const data = verses.data;
  const keys = useMemo(
    () => (m: MethodId) => (data ? portionKeys(data, from, to, m) : []),
    [data, from, to],
  );

  return (
    <View style={styles.stack}>
      {METHODS.map((m) => (
        <Pressable
          key={m.id}
          accessibilityRole="button"
          accessibilityLabel={m.name()}
          accessibilityHint={m.about()}
          disabled={!data}
          onPress={() => {
            haptics.select();
            onPick(m.id, keys(m.id));
          }}
          style={[styles.card, { borderColor: j.outline, backgroundColor: j.surface }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: j.ink }]}>
            {m.name()}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.about, { color: j.soft }]}>
            {m.about()}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12, paddingHorizontal: 20 },
  card: { minHeight: 72, borderWidth: 1, borderRadius: 16, padding: 16, gap: 4, justifyContent: 'center' },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24 },
  about: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
});

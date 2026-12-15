import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { GrammarItem } from '../../api/grammar';
import { useVerseByKey } from '../../api/queries';
import type { Word } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { MushafAyah } from '../teacher/MushafAyah';
import { QuranCard } from './ItemBody';

/** The ayah a Quran grammar item is about, as "1:6". */
export const itemVerseKey = (item: GrammarItem): string | null =>
  item.source.kind === 'quran' ? `${item.source.chapter}:${item.source.verse}` : null;

/** True for an item asked on the printed Mushaf rather than on typed Arabic. */
export const onMushaf = (item: GrammarItem): boolean =>
  item.type === 'tap_mushaf' || (item.type === 'multiple_choice' && item.mushaf !== undefined);

/** The QF word position the item frames: the marked word, or the right word to tap once shown. */
export const markedPosition = (item: GrammarItem): number | null =>
  item.type === 'tap_mushaf' ? item.answer + 1
  : item.type === 'multiple_choice' && item.mushaf ? item.mushaf.marked
  : null;

interface Props {
  item: GrammarItem;
  caption: string | null;
  /** QF word positions drawn with a frame. */
  marked: readonly number[];
  /** QF word positions tapped that were not the answer: a dashed frame, unlike the right one. */
  missed?: readonly number[];
  /** Tap-the-word: called with the 0-based word index (QF position − 1). */
  onPick?: (index: number) => void;
  /** Lock the words once the question is answered. */
  locked?: boolean;
  size?: number;
}

/**
 * A grammar item's ayah drawn from Quran Foundation in the Mushaf's own glyphs, with the asked
 * word framed. Until the ayah arrives it draws nothing in its place: no typed stand-in, ever.
 */
export function MushafItemCard({ item, caption, marked, missed = [], onPick, locked = false, size = 30 }: Props) {
  const j = useJariya();
  const verseKey = itemVerseKey(item) ?? '';
  const verse = useVerseByKey(verseKey);
  if (!verse.data) {
    return (
      <QuranCard caption={caption}>
        <View style={styles.wait} testID="grammar-mushaf-wait">
          {verse.isError ? (
            <Pressable accessibilityRole="button" onPress={() => void verse.refetch()} style={styles.retry}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.waitText, { color: j.soft }]}>
                {copy.grammarAyahError}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.retryText, { color: j.accent }]}>
                {copy.grammarRetry}
              </Text>
            </Pressable>
          ) : (
            <ActivityIndicator accessibilityLabel={copy.grammarAyahLoading} color={j.accent} />
          )}
        </View>
      </QuranCard>
    );
  }
  const locations = marked.map((p) => `${verseKey}:${p}`);
  const frames = Object.fromEntries(missed.map((p) => [`${verseKey}:${p}`, 'missed' as const]));
  const press = (w: Word) => {
    if (onPick && !locked) {
      void haptics.select();
      onPick(w.position - 1);
    }
  };
  return (
    <QuranCard caption={caption}>
      <View testID={`grammar-mushaf-${verseKey}`}>
        <MushafAyah
          verse={verse.data}
          marked={locations}
          frames={frames}
          size={size}
          // When a word is to be tapped, its meaning may be the clue: it is not spoken then.
          speakGloss={!onPick}
          // Words are buttons only when a word is to be tapped.
          onWordPress={onPick ? press : undefined}
        />
      </View>
    </QuranCard>
  );
}

const styles = StyleSheet.create({
  wait: { minHeight: 72, alignItems: 'center', justifyContent: 'center' },
  retry: { alignItems: 'center', gap: 6, paddingVertical: 8, minHeight: 44 },
  waitText: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21, textAlign: 'center' },
  retryText: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 21 },
});

import { QuranText } from '../../ui/QuranText';
import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

interface Props {
  index: number;
  /** The word in Arabic; null when the form has no recorded lemma. */
  arabic: string | null;
  /** What it means, or the kind of word when no meaning is recorded. */
  meaning: string;
  /** Where it first appears, and how often when more than once. */
  place: string;
  selected: boolean;
  onSelect: (index: number) => void;
}

/** One word of the root: a selectable tile, filled when it is the one shown on the map. */
export const RootWordTile = memo(function RootWordTile({ index, arabic, meaning, place, selected, onSelect }: Props) {
  const j = useJariya();
  const ink = selected ? j.buttonInk : j.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={[arabic, meaning, place].filter(Boolean).join(', ')}
      onPress={() => onSelect(index)}
      style={[
        styles.tile,
        selected ? { backgroundColor: j.buttonFill, borderColor: j.buttonFill } : { backgroundColor: j.card, borderColor: j.cardBorder },
      ]}
    >
      {arabic ? (
        <QuranText
          accessibilityLanguage="ar"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.arabic, { color: ink }]}
        >
          {arabic}
        </QuranText>
      ) : null}
      {meaning ? <Text style={[styles.meaning, { color: ink }]}>{meaning}</Text> : null}
      {place ? <Text style={[styles.place, { color: ink }]}>{place}</Text> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: 112,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingTop: 8,
    paddingHorizontal: 8,
    paddingBottom: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl' },
  meaning: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 17, textAlign: 'center' },
  place: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16, textAlign: 'center', opacity: 0.8 },
});

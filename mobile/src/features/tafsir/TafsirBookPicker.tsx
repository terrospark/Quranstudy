import { StyleSheet, View } from 'react-native';
import { TAFSIR_LEVELS, type TafsirLanguage, type TafsirLevel } from '../../api/tafsir';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { Segmented, type Segment, type TafsirColours } from './TafsirChrome';
import { bookFor } from './tafsirBooks';
import { tafsirText } from './tafsirText';

const LANGUAGES: readonly Segment<TafsirLanguage>[] = [
  { value: 'en', label: tafsirText.english, get spoken() { return tafsirText.englishTafsir; } },
  { value: 'ar', label: tafsirText.arabic, get spoken() { return tafsirText.arabicTafsir; } },
];

interface Props {
  language: TafsirLanguage;
  level: TafsirLevel;
  onChoose(language: TafsirLanguage, level: TafsirLevel): void;
  c: TafsirColours;
  /** On a wide page the depth control keeps a fixed width instead of filling the row. */
  wide?: boolean;
}

/**
 * Chooses the tafsir book by how much it says (Simple, Fuller, In depth) and its language.
 * Each of the six books is one depth in one language, so the two controls together name a book.
 */
export function TafsirBookPicker({ language, level, onChoose, c, wide = false }: Props) {
  const depths: Segment<TafsirLevel>[] = TAFSIR_LEVELS.map((value) => ({
    value,
    label: tafsirText.depths[value],
    spoken: `${tafsirText.depths[value]}, ${bookFor(language, value).name}`,
  }));
  const choose = (nextLanguage: TafsirLanguage, nextLevel: TafsirLevel) => {
    if (nextLanguage === language && nextLevel === level) return;
    void haptics.select();
    onChoose(nextLanguage, nextLevel);
  };
  return (
    <View style={[styles.row, wide && styles.rowWide]}>
      <Segmented
        label={copy.tafsirLevel}
        options={depths}
        value={level}
        onChange={(next) => choose(language, next)}
        c={c}
        fill
        style={wide ? styles.depthWide : styles.depth}
      />
      <Segmented label={tafsirText.language} options={LANGUAGES} value={language} onChange={(next) => choose(next, level)} c={c} pad={wide ? 14 : 12} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  rowWide: { gap: 8 },
  depth: { flex: 1 },
  depthWide: { width: 330 },
});

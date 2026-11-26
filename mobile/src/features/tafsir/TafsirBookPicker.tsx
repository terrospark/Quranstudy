import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { TafsirLanguage, TafsirLevel } from '../../api/tafsir';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { TAFSIR_BOOKS } from './tafsirBooks';

const DEPTH: Record<TafsirLevel, string> = {
  get simple() { return copy.tafsirSimple; },
  get moderate() { return copy.tafsirModerate; },
  get detailed() { return copy.tafsirDetailed; },
};
const LANGUAGE: Record<TafsirLanguage, string> = { en: 'English', ar: 'Arabic' };

interface Props {
  language: TafsirLanguage;
  level: TafsirLevel;
  onChoose(language: TafsirLanguage, level: TafsirLevel): void;
  ink: string;
  mutedInk: string;
  borderInk: string;
  accentInk: string;
  accentFaint: string;
}

/** The tafsir books side by side, each named with its depth and language; choosing one reads it. */
export function TafsirBookPicker({ language, level, onChoose, ink, mutedInk, borderInk, accentInk, accentFaint }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={copy.tafsirBook}
      contentContainerStyle={styles.row}
    >
      {TAFSIR_BOOKS.map((book) => {
        const selected = book.language === language && book.level === level;
        return (
          <Pressable
            key={`${book.language}-${book.level}`}
            testID={`tafsir-book-${book.language}-${book.level}`}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${book.name}, ${DEPTH[book.level]}, ${LANGUAGE[book.language]}`}
            onPress={() => {
              if (selected) return;
              void haptics.select();
              onChoose(book.language, book.level);
            }}
            style={({ pressed }) => [
              styles.card,
              { borderColor: selected ? accentInk : borderInk, backgroundColor: selected ? accentFaint : 'transparent' },
              pressed && styles.pressed,
            ]}
          >
            <Text numberOfLines={1} style={[styles.name, { color: selected ? accentInk : ink }, book.language === 'ar' && styles.arabic]}>
              {book.name}
            </Text>
            <View style={styles.captionRow}>
              <Text numberOfLines={1} style={[styles.caption, { color: mutedInk }]}>
                {`${DEPTH[book.level]} · ${LANGUAGE[book.language]}`}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 2 },
  card: { minHeight: 52, minWidth: 128, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, justifyContent: 'center' },
  pressed: { opacity: 0.7, transform: [{ scale: 0.98 }] },
  name: { fontFamily: font.uiSemiBold, fontSize: 14 },
  arabic: { writingDirection: 'rtl', textAlign: 'left' },
  captionRow: { flexDirection: 'row', marginTop: 2 },
  caption: { fontFamily: font.ui, fontSize: 12 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { Chapter } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { MADANI_EDITION, chapterForEditionPage, type MushafEdition } from './mushafEditions';

export const MUSHAF_PAGES = MADANI_EDITION.pageCount;

/** The surah a printed page belongs to: the last one that starts on or before it. */
export function chapterForPage(chapters: readonly Chapter[] | undefined, page: number): number {
  if (!chapters?.length) return 1;
  let id = chapters[0]!.id;
  for (const chapter of chapters) {
    if (chapter.firstPage <= page) id = chapter.id;
  }
  return id;
}

/** The reader link for a page of `edition`; the `print` param says which print the number is in. */
export function pageDeepLink(chapters: readonly Chapter[] | undefined, edition: MushafEdition, page: number): string {
  if (edition.id === 'madani') return `/reader/${chapterForPage(chapters, page)}?page=${page}`;
  return `/reader/${chapterForEditionPage(edition, page)}?page=${page}&print=${edition.id}`;
}

/** Type a printed page number and go there; the reader turns to that page. */
export function PageJump({ onGo, edition = MADANI_EDITION }: { onGo: (page: number) => void; edition?: MushafEdition }) {
  const j = useJariya();
  const [value, setValue] = useState('');
  const page = Number(value);
  const valid = Number.isInteger(page) && page >= 1 && page <= edition.pageCount;

  const submit = () => {
    if (valid) onGo(page);
  };

  return (
    <View style={styles.row}>
      <TextInput
        accessibilityLabel="Page number"
        allowFontScaling={false}
        keyboardType="number-pad"
        maxLength={3}
        value={value}
        onChangeText={(next) => setValue(next.replace(/\D/g, ''))}
        onSubmitEditing={submit}
        placeholder={`Page 1–${edition.pageCount}`}
        placeholderTextColor={j.muted}
        style={[styles.input, { color: j.ink, borderColor: j.outline }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go to page"
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={submit}
        style={[styles.go, { backgroundColor: valid ? j.buttonFill : j.outline }]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.goText, { color: j.buttonInk }]}>Go</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  input: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontFamily: 'Inter-Regular',
    fontSize: 16,
  },
  go: { minHeight: 44, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  goText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
});

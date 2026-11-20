import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { Chapter } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

export const MUSHAF_PAGES = 604;

/** The surah a printed page belongs to: the last one that starts on or before it. */
export function chapterForPage(chapters: readonly Chapter[] | undefined, page: number): number {
  if (!chapters?.length) return 1;
  let id = chapters[0]!.id;
  for (const chapter of chapters) {
    if (chapter.firstPage <= page) id = chapter.id;
  }
  return id;
}

/** Type a printed page number and go there; the reader turns to that page. */
export function PageJump({ onGo }: { onGo: (page: number) => void }) {
  const j = useJariya();
  const [value, setValue] = useState('');
  const page = Number(value);
  const valid = Number.isInteger(page) && page >= 1 && page <= MUSHAF_PAGES;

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
        placeholder={`Page 1–${MUSHAF_PAGES}`}
        placeholderTextColor={j.muted}
        style={[styles.input, { color: j.ink, borderColor: j.outline }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go to page"
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={submit}
        style={[styles.go, { backgroundColor: valid ? j.accent : j.outline }]}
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

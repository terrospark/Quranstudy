import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { Word } from '../../api/types';
import { useAyahRoots, type WordRoot } from '../../api/roots';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { useReaderSettings } from './readerSettings';
import { arabicFace, wordText } from './script';
import { nastaliqText } from './MushafLines';
import { parseTajweed, tajweedColour } from './tajweed';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from './sheetStyles';
import { useVerse } from './useVerse';

/** Every word of one ayah with its meaning and root; tap a word to study it. */
export function AyahWordsSheet({ verseKey }: { verseKey: string }) {
  const j = useJariya();
  const { verse, settled, error, refetch } = useVerse(verseKey);
  // One request for the whole ayah; a failure or missing data just leaves the root column empty.
  const roots = useAyahRoots(verseKey).data;
  const byLocation = new Map((roots ?? []).map((r) => [r.location, r]));
  const words = verse?.words.filter((w) => w.charType === 'word') ?? [];

  let body;
  if (verse) {
    body = words.map((w) => (
      <WordRow key={w.location} word={w} info={roots ? (byLocation.get(w.location) ?? null) : undefined} />
    ));
  } else if (error) {
    body = <ErrorCard error={error} message={copy.errorAyah} onRetry={refetch} />;
  } else if (settled) {
    body = <Text style={[sheet.rowText, { color: j.soft }]}>This ayah couldn’t be found</Text>;
  } else {
    body = <Shimmer width="100%" height={160} radius={16} />;
  }

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text
        accessibilityRole="header"
        style={[sheet.heading, { color: j.ink }]}
      >{`${copy.wordsAndRoots} · ${verseKey}`}</Text>
      {body}
    </ScrollView>
  );
}

/** `info`: undefined while unknown (loading, failed, not available), null when the server has no entry. */
function WordRow({ word, info }: { word: Word; info: WordRoot | null | undefined }) {
  const j = useJariya();
  const script = useReaderSettings((s) => s.script);
  const tajweed = useReaderSettings((s) => s.tajweed);
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  const fontScale = useReaderSettings((s) => s.fontScale) ?? 1;
  const translationScale = useReaderSettings((s) => s.translationScale) ?? 1;
  const face = arabicFace(script);
  const rawText = wordText(word, script);
  const text = script === 'indopak' ? nastaliqText(rawText) : rawText;
  const segments = useMemo(
    () => (tajweed && (script === 'uthmani' || script === 'naskh') && word.textTajweed ? parseTajweed(word.textTajweed) : null),
    [tajweed, script, word.textTajweed],
  );
  // Nothing while loading, and nothing when roots are unavailable or failed: the word row still works.
  const root = info === undefined ? '' : info?.root ? info.root.letters.split('').join(' ') : '—';
  const wordFontSize = 28 * face.sizeFactor * fontScale;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}: ${word.translation.text}${root && root !== '—' ? `, root ${root}` : ''}`}
      onPress={() => router.push(`/reader/word?loc=${word.location}`)}
      style={[sheet.row, styles.row]}
    >
      <Text accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink, fontFamily: face.family, fontSize: wordFontSize, lineHeight: wordFontSize * face.lineRatio }]}>
        {segments
          ? segments.map((segment, i) => (
              <Text key={`${i}-${segment.text}`} accessibilityLanguage="ar" style={segment.rule ? { color: tajweedColour(segment.rule, readerStyle, j.bg) } : undefined}>
                {segment.text}
              </Text>
            ))
          : text}
      </Text>
      <View style={styles.meaning}>
        <Text style={[sheet.rowText, { color: j.ink, fontSize: 16 * translationScale }]}>{word.translation.text}</Text>
      </View>
      <Text style={[styles.root, { color: j.muted }]}>{root}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 4 },
  arabic: {
    fontFamily: 'AmiriQuran',
    fontSize: 28,
    lineHeight: 56,
    writingDirection: 'rtl',
    minWidth: 72,
  },
  meaning: { flex: 1 },
  root: {
    fontFamily: 'AmiriQuran',
    fontSize: 22,
    lineHeight: 44,
    writingDirection: 'rtl',
    minWidth: 48,
    textAlign: 'right',
  },
});

import { openWord } from './ayahActions';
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
import { formBadgeText } from '../roots/grammarTerms';
import { readerWords } from './text/readerWords';
import { MushafWordText } from '../teacher/MushafAyah';
import { MushafFaceGroup, ROW_HOLD_MS } from './MushafFace';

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
    body = (
      <MushafFaceGroup words={words} showing={verseKey} wait={ROW_HOLD_MS}>
        {words.map((w) => (
          <WordRow key={w.location} word={w} info={roots ? (byLocation.get(w.location) ?? null) : undefined} />
        ))}
      </MushafFaceGroup>
    );
  } else if (error) {
    body = <ErrorCard error={error} message={copy.errorAyah} onRetry={refetch} />;
  } else if (settled) {
    body = <Text style={[sheet.rowText, { color: j.soft }]}>{readerWords('ayahNotFound')}</Text>;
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
  const rootMeanings = Array.isArray(info?.root?.meaning) ? info!.root!.meaning : [];
  const occurrences = typeof info?.root?.occurrences === 'number' && info.root.occurrences > 0 ? info.root.occurrences : null;
  const formBadge = formBadgeText(info?.formLabel);
  const wordFontSize = 28 * face.sizeFactor * fontScale;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}: ${word.translation.text}${root && root !== '—' ? `, ${readerWords('rootSpoken', { letters: root })}` : ''}`}
      onPress={() => openWord(word.location)}
      style={[sheet.row, styles.row, { borderColor: j.outline, backgroundColor: j.surface }]}
    >
      {script === 'uthmani' && !segments ? (
        // The row speaks the word.
        <MushafWordText word={word} size={wordFontSize} line={face.lineRatio} color={j.ink} accessibilityLabel={null} style={styles.printed} />
      ) : (
      <Text accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink, fontFamily: face.family, fontSize: wordFontSize, lineHeight: wordFontSize * face.lineRatio }]}>
        {segments
          ? segments.map((segment, i) => (
              <Text key={`${i}-${segment.text}`} accessibilityLanguage="ar" style={segment.rule ? { color: tajweedColour(segment.rule, readerStyle, j.bg) } : undefined}>
                {segment.text}
              </Text>
            ))
          : text}
      </Text>
      )}
      <View style={styles.meaning}>
        <Text style={[sheet.rowText, { color: j.ink, fontSize: 16 * translationScale, fontFamily: 'Inter-SemiBold' }]}>
          {word.translation.text}
        </Text>
        {word.transliteration.text !== '' && (
          <Text style={[styles.translit, { color: j.muted, fontSize: 12.5 * translationScale }]}>
            {word.transliteration.text}
          </Text>
        )}
        {(formBadge || info?.lemma || rootMeanings.length > 0 || occurrences !== null) && (
          <View style={styles.metaRow}>
            {formBadge && (
              <View style={[styles.badge, { backgroundColor: j.goldFaint, borderColor: j.outline }]}>
                <Text style={[styles.badgeText, { color: j.soft }]}>{formBadge}</Text>
              </View>
            )}
            {info?.lemma && (
              <View style={[styles.badge, { backgroundColor: j.goldFaint, borderColor: j.outline }]}>
                <Text style={[styles.badgeText, { color: j.muted }]}>{readerWords('lemmaIs', { word: info.lemma })}</Text>
              </View>
            )}
            {occurrences !== null && (
              <Text style={[styles.freqText, { color: j.muted }]}>{readerWords('timesInQuran', { n: occurrences })}</Text>
            )}
          </View>
        )}
        {rootMeanings.length > 0 && (
          <Text numberOfLines={1} style={[styles.rootMeaningLine, { color: j.soft }]}>
            {readerWords('rootMeans', { meanings: rootMeanings.slice(0, 3).join(', ') })}
          </Text>
        )}
      </View>
      <View style={[styles.rootPill, root && root !== '—' ? { backgroundColor: j.goldFaint, borderColor: j.outline } : null]}>
        <Text style={[styles.root, { color: root && root !== '—' ? j.goldText : j.muted }]}>{root}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  printed: { minWidth: 72, writingDirection: 'rtl', textAlign: 'auto' },
  arabic: {
    fontFamily: 'AmiriQuran',
    fontSize: 28,
    lineHeight: 56,
    writingDirection: 'rtl',
    minWidth: 72,
  },
  meaning: { flex: 1, gap: 3 },
  translit: { fontFamily: 'Inter-Regular', fontStyle: 'italic' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeText: { fontFamily: 'Inter-Medium', fontSize: 11 },
  freqText: { fontFamily: 'Inter-Regular', fontSize: 11 },
  rootMeaningLine: { fontFamily: 'Inter-Regular', fontSize: 12, marginTop: 1 },
  rootPill: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  root: {
    fontFamily: 'AmiriQuran',
    fontSize: 22,
    lineHeight: 38,
    writingDirection: 'rtl',
    minWidth: 44,
    textAlign: 'center',
  },
});

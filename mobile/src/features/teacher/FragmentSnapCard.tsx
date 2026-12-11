import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { FragmentSnapItem } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';

interface WordToken {
  position: number;
  arabic: string;
}

interface Props {
  words: readonly WordToken[];
  fragments: readonly FragmentSnapItem[];
  onSnapCorrect?: (fragmentId: string) => void;
}

/**
 * Interactive Fragment Snap, 'Amil Beams & Skeleton Zoom (ADR 0008).
 * Learners tap adjacent words to bracket verified grammatical fragments into collapsible pills.
 */
export function FragmentSnapCard({ words, fragments, onSnapCorrect }: Props) {
  const j = useJariya();
  const [selectedPositions, setSelectedPositions] = useState<number[]>([]);
  const [snappedIds, setSnappedIds] = useState<string[]>([]);
  const [skeletonMode, setSkeletonMode] = useState(false);

  const toggleWord = (pos: number) => {
    void haptics.tick();
    const next = selectedPositions.includes(pos)
      ? selectedPositions.filter((p) => p !== pos)
      : [...selectedPositions, pos].sort((a, b) => a - b);

    const matched = fragments.find(
      (f) =>
        !snappedIds.includes(f.id) &&
        next.length === f.endPos - f.startPos + 1 &&
        next[0] === f.startPos &&
        next[next.length - 1] === f.endPos,
    );
    if (matched) {
      void haptics.select();
      setSnappedIds((prev) => [...prev, matched.id]);
      setSelectedPositions([]);
      onSnapCorrect?.(matched.id);
    } else {
      setSelectedPositions(next);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]} testID="fragment-snap-card">
      <View style={styles.header}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {copy.teacherFragmentSnapTitle}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setSkeletonMode((s) => !s)}
          style={[styles.toggle, { borderColor: j.outline, backgroundColor: skeletonMode ? j.buttonFill : j.surface }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontSize: 12, fontWeight: '600', color: skeletonMode ? j.buttonInk : j.ink }}>
            {copy.teacherSkeletonZoom}
          </Text>
        </Pressable>
      </View>

      {!skeletonMode ? (
        <View style={styles.wordRow}>
          {words.map((w) => {
            const active = selectedPositions.includes(w.position);
            const inSnapped = fragments.some(
              (f) => snappedIds.includes(f.id) && w.position >= f.startPos && w.position <= f.endPos,
            );
            return (
              <Pressable
                key={w.position}
                accessibilityRole="button"
                onPress={() => toggleWord(w.position)}
                style={[
                  styles.wordChip,
                  {
                    borderColor: inSnapped ? j.goldText : active ? j.accent : j.outline,
                    backgroundColor: active ? j.surface : j.card,
                  },
                ]}
              >
                <Text
                  accessibilityLanguage="ar"
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.arabic, { color: j.ink }]}
                >
                  {w.arabic}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Snapped Phrase Pills & 'Amil Beams */}
      <View style={styles.pills}>
        {fragments
          .filter((f) => skeletonMode || snappedIds.includes(f.id))
          .map((f) => {
            const phrase = words
              .filter((w) => w.position >= f.startPos && w.position <= f.endPos)
              .map((w) => w.arabic)
              .join(' ');
            return (
              <View
                key={f.id}
                style={[styles.pill, { backgroundColor: j.surface, borderColor: j.goldBadge }]}
              >
                <Text accessibilityLanguage="ar" style={[styles.pillArabic, { color: j.ink }]}>
                  {phrase}
                </Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillLabel, { color: j.goldText }]}>
                  {f.label}
                  {f.amilBeam ? ` · ${f.amilBeam.fromPos} ⟶ ${f.amilBeam.toPos}` : ''}
                </Text>
                {f.showIkhtilafDisclosure && f.ikhtilafNote?.en ? (
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ikhtilaf, { color: j.muted }]}>
                    {copy.teacherIkhtilafLabel}: {f.ikhtilafNote.en}
                  </Text>
                ) : null}
              </View>
            );
          })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  toggle: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center' },
  wordRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  wordChip: { minHeight: 48, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 50, writingDirection: 'rtl' },
  pills: { gap: 8 },
  pill: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  pillArabic: { fontFamily: 'AmiriQuran', fontSize: 20, lineHeight: 45, writingDirection: 'rtl', textAlign: 'right' },
  pillLabel: { fontSize: 13, fontWeight: '600' },
  ikhtilaf: { fontSize: 12, lineHeight: 18 },
});

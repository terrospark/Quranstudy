import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { nextStatus, useHifz, useSetAyahStatus, type AyahStatus } from '../../api/hifz';
import type { Juz } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { Icon } from '../../ui/icons';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

const CELL = 56;
const GAP = 8;
const PADDING = 20;

/** Columns that fit `width`: cells grow with the font scale, so large text gets fewer, wider cells. */
export function gridColumns(width: number, fontScale: number): number {
  const cell = CELL * Math.max(1, fontScale);
  return Math.max(1, Math.floor((width + GAP) / (cell + GAP)));
}

/** The juz holding `chapter:verse`, from each juz's "first-last" ranges; 0 when unknown. */
export function juzFor(juzs: Juz[], chapter: number, verse: number): number {
  for (const j of juzs) {
    const range = j.verseMapping[chapter];
    if (!range) continue;
    const [a, b] = range.split('-').map(Number);
    if (verse >= a && verse <= b) return j.number;
  }
  return 0;
}

interface Props {
  learnerId: string | null;
  chapter: number;
  versesCount: number;
  /** The juz an ayah of this chapter is in (sent with each change, as Flutter does). */
  juzOf: (verse: number) => number;
}

/** The surah's ayat as numbered cells; a tap cycles new -> learning -> memorized. */
export function SurahGrid({ learnerId, chapter, versesCount, juzOf }: Props) {
  const j = useJariya();
  const { width, fontScale } = useContentDimensions();
  const hifz = useHifz(learnerId);
  const setStatus = useSetAyahStatus(learnerId);

  const statuses = useMemo(() => {
    const m = new Map<string, AyahStatus>();
    for (const a of hifz.data ?? []) if (a.chapter === chapter) m.set(a.verseKey, a.status);
    return m;
  }, [hifz.data, chapter]);

  if (hifz.error) return <ErrorCard error={hifz.error} message={copy.errorMemorize} onRetry={() => void hifz.refetch()} />;
  if (!hifz.data) {
    return (
      <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={styles.pad}>
        <Shimmer width="100%" height={240} radius={14} />
      </View>
    );
  }

  const available = width - PADDING * 2;
  const columns = gridColumns(available, fontScale);
  const size = (available - GAP * (columns - 1)) / columns;
  const rows: number[][] = [];
  for (let v = 1; v <= versesCount; v += columns) {
    rows.push(Array.from({ length: Math.min(columns, versesCount - v + 1) }, (_, i) => v + i));
  }

  const tap = (verse: number, status: AyahStatus) => {
    // The server rejects juz outside 1-30; never post one we could not work out.
    const juz = juzOf(verse);
    if (juz < 1) {
      void haptics.warn();
      return;
    }
    void haptics.tick();
    setStatus.mutate({
      status: nextStatus(status),
      items: [{ verseKey: `${chapter}:${verse}`, juz }],
    });
  };

  const clear = withAlpha(j.bg, 0);
  const look = (s: AyahStatus) =>
    s === 'memorized'
      ? { cell: { backgroundColor: j.accent, borderColor: j.accent }, text: j.bg }
      : s === 'learning'
        ? { cell: { backgroundColor: withAlpha(j.accent, 0.4), borderColor: j.accent }, text: j.ink }
        : { cell: { backgroundColor: clear, borderColor: j.outline }, text: j.ink };

  return (
    <View testID="surah-grid" style={[styles.pad, styles.grid]}>
      {rows.map((row) => (
        <View key={row[0]} testID="surah-grid-row" style={styles.row}>
          {row.map((verse) => {
            const status = statuses.get(`${chapter}:${verse}`) ?? 'new';
            const { cell, text } = look(status);
            return (
              <Pressable
                key={verse}
                accessibilityRole="button"
                accessibilityLabel={copy.ayahCell(verse, copy.hifzStatus(status))}
                accessibilityHint={copy.ayahCellHint(copy.hifzStatus(nextStatus(status)))}
                onPress={() => tap(verse, status)}
                style={({ pressed }) => [
                  styles.cell,
                  cell,
                  { width: size, height: size, opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: text }]}>
                  {verse}
                </Text>
                {/* A sign as well as the fill, so the state does not rest on colour. */}
                {status === 'new' ? null : (
                  <View testID={`ayah-mark-${status}`} style={styles.mark}>
                    {status === 'memorized' ? (
                      <Icon name="check" color={text} size={12} />
                    ) : (
                      <View style={[styles.dot, { borderColor: text }]} />
                    )}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: PADDING },
  grid: { gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  cell: { borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  mark: { position: 'absolute', top: 5, right: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { nextStatus, useHifz, useSetAyahStatus, type AyahStatus } from '../../api/hifz';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { blend, contrast, withAlpha } from '../../theme/contrast';
import { statusInk } from '../../theme/status';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { memPlanText as t } from './memPlanText';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

const CELL = 44;
const GAP = 6;
/** The board shows seven ayat a row; more fit only on a wide screen. */
const MAX_COLUMNS = 7;

/** Columns that fit `width`: cells grow with the font scale, so large text gets fewer, wider cells. */
export function ayahColumns(width: number, fontScale: number): number {
  const cell = CELL * Math.max(1, fontScale);
  return Math.min(MAX_COLUMNS, Math.max(1, Math.floor((width + GAP) / (cell + GAP))));
}

/** Fill, edge and number colours of one cell; memorized and learning use the shared status colours. */
export function cellLook(
  status: AyahStatus,
  surface: string,
  ink: string,
  outline: string,
): { fill: string; edge: string; text: string } {
  if (status === 'memorized') {
    const fill = statusInk('memorized', surface, 3);
    const text = contrast(surface, fill) >= contrast(ink, fill) ? surface : ink;
    return { fill, edge: fill, text };
  }
  if (status === 'learning') {
    const edge = statusInk('learning', surface, 3);
    return { fill: blend(withAlpha(edge, 0.16), surface), edge, text: ink };
  }
  return { fill: surface, edge: outline, text: ink };
}

interface Props {
  learnerId: string | null;
  chapter: number;
  /** The surah's name, the card's heading. */
  name: string;
  versesCount: number;
  /** The juz an ayah of this chapter is in; 0 when unknown (the change is then not sent). */
  juzOf: (verse: number) => number;
}

/** One surah's ayat as numbered cells in a card; a tap cycles new -> learning -> memorized. */
export function AyahGrid({ learnerId, chapter, name, versesCount, juzOf }: Props) {
  const j = useJariya();
  const { width: screen, fontScale } = useContentDimensions();
  // Inner width of the card (page padding 20 + card padding 16 on each side) until it has laid out.
  const [width, setWidth] = useState(screen - 72);
  const hifz = useHifz(learnerId);
  const setStatus = useSetAyahStatus(learnerId);

  let body;
  if (hifz.error) {
    body = <ErrorCard error={hifz.error} message={copy.errorMemorize} onRetry={() => void hifz.refetch()} />;
  } else if (!hifz.data) {
    body = (
      <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar">
        <Shimmer width="100%" height={CELL * 2 + GAP} radius={12} />
      </View>
    );
  } else {
    // The card may be translucent: judge the colours against what is really behind the cells.
    const surface = blend(j.card, j.bg);
    const statuses = new Map<string, AyahStatus>();
    for (const a of hifz.data) if (a.chapter === chapter) statuses.set(a.verseKey, a.status);
    const columns = ayahColumns(width, fontScale);
    const size = (width - GAP * (columns - 1)) / columns;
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
      setStatus.mutate({ status: nextStatus(status), items: [{ verseKey: `${chapter}:${verse}`, juz }] });
    };
    body = (
      <View testID="ayah-grid" style={styles.grid}>
        {rows.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((verse) => {
              const status = statuses.get(`${chapter}:${verse}`) ?? 'new';
              const look = cellLook(status, surface, j.ink, j.outline);
              const stage = copy.hifzStatus(status);
              return (
                <Pressable
                  key={verse}
                  testID={`ayah-cell-${verse}`}
                  accessibilityRole="button"
                  accessibilityLabel={copy.ayahCell(verse, stage)}
                  accessibilityHint={copy.ayahCellHint(copy.hifzStatus(nextStatus(status)))}
                  onPress={() => tap(verse, status)}
                  style={({ pressed }) => [
                    styles.cell,
                    {
                      width: size,
                      minHeight: CELL * Math.max(1, fontScale),
                      backgroundColor: look.fill,
                      borderColor: look.edge,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: look.text }]}>
                    {verse}
                  </Text>
                  {/* A sign as well as the fill, so the state does not rest on colour. */}
                  {status === 'new' ? null : (
                    <View testID={`ayah-mark-${status}`} style={styles.mark}>
                      {status === 'memorized' ? (
                        <Icon name="check" color={look.text} size={12} />
                      ) : (
                        <View style={[styles.dot, { borderColor: look.text }]} />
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

  return (
    <View style={styles.pad}>
      <Card style={styles.card}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {name}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
          {t.gridHint}
        </Text>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>{body}</View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { padding: 16, gap: 12 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 17, lineHeight: 22 },
  hint: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  grid: { gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  cell: { borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  mark: { position: 'absolute', top: 4, right: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
});

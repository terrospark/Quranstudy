import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { quranLtr } from '../../../ui/quranDirection';
import { fitQcfPageBox } from '../../reader/mushafLayout';
import type { MushafStyle } from '../../reader/mushafStyles';
import { QCF_INK_OVERHANG_EM } from '../../reader/qcfInkOverhang';
import type { ReciteWord } from '../useReciteSession';
import type { PageModel } from './recitePageModel';
import { ReciteWordCell } from './ReciteWordCell';

export interface RecitePick {
  chapter: number;
  from: number;
  to: number;
  /** The ayah the passage ends at now. */
  stop: number;
}

export interface RecitePageProps {
  model: PageModel;
  /** The session's words, by passage index. */
  words: readonly ReciteWord[];
  style: MushafStyle;
  /** The page's QCF font family once loaded; null draws Uthmani text in `fallbackFamily`. */
  family: string | null;
  fallbackFamily: string;
  /** Room for the page, in points. */
  width: number;
  height: number;
  /** The session's wrong tries at the current word (deepens the smudge). */
  tries: number;
  peeking: boolean;
  /** Ayat finished in this sitting glow once; finished before the screen opened (a replay) stay plain. */
  gild: boolean;
  /** A thread mark points at this passage word; `n` changes on every press. */
  pulse: { index: number; n: number } | null;
  /** Surah and juz above the lines, the page number below. */
  header: string;
  reduced: boolean;
  /** Before starting: tapping an ayah of `chapter` from `from` to `to` ends the passage there. Null once locked. */
  pick?: RecitePick | null;
  /** Must keep one identity: it reaches every cell. */
  onPick?: (verse: number) => void;
  /** The page as one element for screen readers: the words recited so far. */
  accessibilityLabel: string;
}

const PAD_X = 18;
const PAD_Y = 14;
const CHROME = 46;
/** Uthmani text is wider than the page font per em; this keeps a fallback line on one row. */
const FALLBACK_SCALE = 0.78;

/**
 * The printed page, writing itself as the learner recites. Lines and per-cell geometry are computed once per
 * page and size; per word only the cell's own plain props change, so a said word redraws itself and the next.
 */
function RecitePageImpl(p: RecitePageProps) {
  const fit = useMemo(
    () =>
      fitQcfPageBox({
        pageNumber: p.model.page,
        lines: p.model.lines.map((l) => ({ key: String(l.number), words: l.cells.length, centered: l.centered })),
        availableWidth: p.width - PAD_X * 2,
        availableHeight: p.height - PAD_Y * 2 - CHROME,
        gridLines: 15,
      }),
    [p.model, p.width, p.height],
  );

  // Position of each passage word within its ayah (for the gild wave) and which ayat are complete.
  const ayahPlace = useMemo(() => {
    const place: number[] = [];
    let ayah = -1;
    let n = 0;
    p.words.forEach((w, i) => {
      n = w.ayah === ayah ? n + 1 : 0;
      ayah = w.ayah;
      place[i] = n;
    });
    return place;
  }, [p.words]);
  // Ayat with a word still to say; the rest are complete.
  const unfinished = useMemo(() => {
    const open = new Set<number>();
    for (const w of p.words) if (w.state !== 'said' && w.state !== 'helped') open.add(w.ayah);
    return open;
  }, [p.words]);

  const fontSize = p.family ? fit.fontSize : fit.fontSize * FALLBACK_SCALE;
  const lineHeight = fit.lineBox;
  const { ink, rule, medallion, page, muted } = p.style;
  const accent = medallion;

  return (
    <View
      style={[styles.page, { backgroundColor: page, borderColor: rule, width: p.width, height: p.height }]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={p.accessibilityLabel}
      testID="recite-page"
    >
      <View style={[styles.innerRule, { borderColor: rule }]} pointerEvents="none" />
      <Text style={[styles.header, { color: muted }]} allowFontScaling={false} numberOfLines={1}>
        {p.header}
      </Text>
      <View style={styles.block}>
        {p.model.lines.map((line, li) => {
          const lf = fit.lines[li];
          return (
            <View
              key={line.number}
              style={[
                styles.line,
                {
                  height: lineHeight,
                  marginBottom: li < p.model.lines.length - 1 ? fit.leading : 0,
                  justifyContent: lf?.align === 'justify' ? 'space-between' : 'center',
                  gap: lf?.align === 'justify' ? undefined : fontSize * 0.2,
                },
              ]}
            >
              {line.cells.map((c) => {
                const i = c.passageIndex;
                const w = i === null ? undefined : p.words[i];
                const state = w?.state ?? null;
                const [chapter, ayahNumber] = c.verseKey.split(':').map(Number) as [number, number];
                const pick = p.pick && p.pick.chapter === chapter ? p.pick : null;
                return (
                  <ReciteWordCell
                    key={c.key}
                    glyph={c.glyph}
                    text={c.text}
                    family={p.family}
                    fallbackFamily={p.fallbackFamily}
                    fontSize={fontSize}
                    lineHeight={lineHeight}
                    overhang={(p.family && QCF_INK_OVERHANG_EM[`${p.model.page}|${c.glyph}`]) || 0}
                    ink={c.end && c.inPassage ? medallion : ink}
                    accent={accent}
                    rule={rule}
                    faint={!c.inPassage}
                    end={c.end}
                    state={state}
                    paused={w?.paused ?? false}
                    tries={state === 'retry' ? p.tries : 0}
                    peeking={p.peeking && state === 'current'}
                    gild={p.gild && c.inPassage && !unfinished.has(ayahNumber) && i !== null}
                    gildDelay={i === null ? 0 : (ayahPlace[i] ?? 0) * 60}
                    pulse={p.pulse && i !== null && p.pulse.index === i ? p.pulse.n : 0}
                    reduced={p.reduced}
                    pickVerse={pick && ayahNumber >= pick.from && ayahNumber <= pick.to ? ayahNumber : 0}
                    onPick={p.onPick}
                    stop={pick !== null && c.end && ayahNumber === pick.stop}
                  />
                );
              })}
            </View>
          );
        })}
      </View>
      <Text style={[styles.folio, { color: muted }]} allowFontScaling={false}>
        {p.model.page.toLocaleString('ar-EG')}
      </Text>
    </View>
  );
}

export const RecitePage = memo(RecitePageImpl);

// Not clipped: the widest words reach past the page's side padding, and a clipped page would cut them.
const styles = StyleSheet.create({
  page: { borderWidth: 1.5, borderRadius: 6, paddingHorizontal: PAD_X, paddingVertical: PAD_Y },
  innerRule: { position: 'absolute', top: 5, left: 5, right: 5, bottom: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 3 },
  header: { textAlign: 'center', fontSize: 12, height: 22, lineHeight: 22 },
  block: { flex: 1, justifyContent: 'center' },
  line: { ...quranLtr, flexDirection: 'row-reverse', alignItems: 'center' },
  folio: { textAlign: 'center', fontSize: 12, height: 22, lineHeight: 22 },
});

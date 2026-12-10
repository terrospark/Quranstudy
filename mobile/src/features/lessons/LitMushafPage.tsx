import { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type LayoutChangeEvent } from 'react-native';
import { useVersesByPage } from '../../api/queries';
import { blend, withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { quranLtr } from '../../ui/quranDirection';
import { fitQcfPageBox, MUSHAF_WORD_GAP_RATIO, mushafInkPad, mushafInkPadY } from '../reader/mushafLayout';
import { QCF_INK_OVERHANG_EM } from '../reader/qcfInkOverhang';
import { useHoldForQcfFont, useQcfPageFont } from '../reader/qcfFont';
import type { LearnPath } from './learnPath';
import { litText } from './learnText';
import { buildLitPage, faintAlpha, lessonBar, type LitWord } from './litPage';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

/** The page font is capped here, so an iPad shows the page at a calm reading size, not a poster. */
const MAX_FONT = 30;
/** Page 1 has seven printed lines of text under its surah header. */
const PAGE_ONE_LINES = 7;
/**
 * The UthmanicHafs fallback is drawn at this share of the page font. Its widest page-1 line
 * (line 6, gaps included) is 12.29em at the fallback size: 0.9 × 12.29 = 11.06em, inside the
 * 12.4em the page font is fitted to. Pinned by litMushafPage.test.ts.
 */
export const FALLBACK_SCALE = 0.9;
const CARD_PAD = 16;
const FALLBACK_FACE = 'UthmanicHafs';

interface Props {
  path: LearnPath | null;
  /** False for a guest or when progress failed to load: then no word is marked as known or not. */
  progressKnown: boolean;
  /** Width the card is laid out in before it measures itself; the screen width less the margins otherwise. */
  initialWidth?: number;
}

/**
 * Al-Fātiḥah exactly as the printed mushaf sets it (KFGQPC QCF V2, page 1), with every word the
 * learner has studied in full ink, the next lesson's words in gold, and the rest held back. Tap
 * a word for its meaning and the lesson that teaches it.
 */
export function LitMushafPage({ path, progressKnown, initialWidth }: Props) {
  const j = useJariya();
  const screen = useContentDimensions();
  const verses = useVersesByPage(1);
  const family = useQcfPageFont(1, true);
  const holding = useHoldForQcfFont(1, true);
  const [measured, setMeasured] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const page = useMemo(
    () => (verses.data ? buildLitPage(verses.data, path, progressKnown) : null),
    [verses.data, path, progressKnown],
  );
  const bar = useMemo(() => lessonBar(path, progressKnown), [path, progressKnown]);
  const surface = useMemo(() => blend(j.card, j.bg), [j.card, j.bg]);
  const faint = useMemo(() => withAlpha(j.ink, faintAlpha(j.ink, surface)), [j.ink, surface]);

  const width = Math.max(1, measured ?? (initialWidth ?? screen.width - 40) - CARD_PAD * 2);
  const lineCount = page?.lines.length || PAGE_ONE_LINES;
  const fit = fitQcfPageBox({
    pageNumber: 1,
    lines: Array.from({ length: lineCount }, (_, i) => ({ key: String(i), words: 1, centered: true })),
    availableWidth: width,
    maxFontSize: MAX_FONT,
  });
  const blockHeight = lineCount * fit.lineBox + Math.max(0, lineCount - 1) * fit.leading;

  const qcf = Boolean(family && page?.hasGlyphs);
  const ready = page !== null && page.lines.length > 0 && (qcf || !holding);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setMeasured((prev) => (prev === w ? prev : w));
  }, []);
  const toggle = useCallback((key: string) => setPicked((prev) => (prev === key ? null : key)), []);

  const chosen = useMemo(() => {
    if (!picked || !page) return null;
    for (const line of page.lines) for (const w of line.words) if (w.key === picked) return w;
    return null;
  }, [picked, page]);

  const colourOf = (w: LitWord): string =>
    w.marker ? j.goldText : w.state === 'known' || w.state === 'neutral' ? j.ink : w.state === 'next' ? j.goldText : faint;

  const face = qcf ? family! : FALLBACK_FACE;
  const fontSize = qcf ? fit.fontSize : fit.fontSize * FALLBACK_SCALE;
  const padY = mushafInkPadY(fontSize, qcf ? 'qcf' : FALLBACK_FACE);
  const selectedBg = withAlpha(j.accent, 0.14);

  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]} testID="lit-page">
      <Text style={[styles.label, { color: j.soft }]}>{litText.pageLabel}</Text>
      <View onLayout={onLayout} style={[styles.block, { height: blockHeight }]}>
        {ready
          ? page!.lines.map((line, i) => (
              <View
                key={line.key}
                testID={`lit-line-${line.lineNumber}`}
                style={[
                  styles.line,
                  {
                    height: fit.lineBox,
                    marginBottom: i < page!.lines.length - 1 ? fit.leading : 0,
                    columnGap: qcf ? 0 : fontSize * MUSHAF_WORD_GAP_RATIO,
                  },
                ]}
              >
                {line.words.map((w) => (
                  <LitWordView
                    key={w.key}
                    word={w}
                    family={face}
                    glyph={qcf ? w.glyph! : w.text}
                    fontSize={fontSize}
                    lineBox={fit.lineBox}
                    padX={mushafInkPad(fontSize, qcf && w.glyph ? QCF_INK_OVERHANG_EM[`1|${w.glyph}`] ?? 0 : 0)}
                    padTop={padY.top}
                    padBottom={padY.bottom}
                    // A picked word shows in full ink, so its faint tint never meets the highlight.
                    color={picked === w.key && w.state === 'later' ? j.ink : colourOf(w)}
                    selected={picked === w.key}
                    selectedBg={selectedBg}
                    label={wordLabel(w)}
                    onPick={toggle}
                  />
                ))}
              </View>
            ))
          : verses.isError && !verses.data
            ? <Text style={[styles.unavailable, { color: j.soft }]}>{litText.pageUnavailable}</Text>
            : <Skeleton lines={lineCount} lineBox={fit.lineBox} leading={fit.leading} colour={withAlpha(j.ink, 0.07)} />}
      </View>

      <View style={styles.caption} accessibilityLiveRegion="polite">
        {chosen ? (
          <>
            <Text style={[styles.gloss, { color: j.ink }]} numberOfLines={2}>
              {chosen.gloss ?? chosen.arabic}
            </Text>
            {stateLine(chosen) ? (
              <Text style={[styles.state, { color: chosen.state === 'next' ? j.goldText : j.soft }]}>
                {stateLine(chosen)}
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={[styles.hint, { color: j.soft }]}>{progressKnown ? litText.hintKnown : litText.hintNeutral}</Text>
        )}
      </View>

      {progressKnown && page && page.total > 0 ? (
        <Text style={[styles.count, { color: j.ink }]}>{litText.wordsKnown(page.known, page.total)}</Text>
      ) : null}

      {bar ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={progressKnown ? litText.barLabel(bar.done, bar.segments.length) : undefined}
          accessibilityValue={bar.familiar === null ? undefined : { min: 0, max: 100, now: bar.familiar }}
          style={styles.barWrap}
          testID="lesson-bar"
        >
          <View style={styles.bar}>
            {bar.segments.map((s) => (
              <View
                key={s.id}
                testID={`bar-${s.id}`}
                style={[
                  styles.segment,
                  { flex: s.share },
                  s.completed
                    ? { backgroundColor: j.accent }
                    : s.isNext
                      ? { backgroundColor: j.gold }
                      : { backgroundColor: withAlpha(j.ink, 0.14) },
                ]}
              />
            ))}
            {bar.rest > 0 ? <View style={[styles.segment, { flex: bar.rest, backgroundColor: withAlpha(j.ink, 0.05) }]} /> : null}
          </View>
          {bar.familiar !== null ? (
            <Text style={[styles.familiar, { color: j.soft }]}>{litText.familiar(bar.familiar)}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function stateLine(w: LitWord): string | null {
  // Progress unknown: say what the word means, never whether it is theirs.
  if (w.state === 'neutral') return null;
  if (w.state === 'known') return litText.wordKnown;
  if (w.state === 'next') return litText.wordNext;
  return w.lesson ? litText.wordLater(w.lesson.number, w.lesson.title) : litText.wordUnplanned;
}

function wordLabel(w: LitWord): string {
  return [w.arabic, w.gloss, stateLine(w)].filter(Boolean).join('. ');
}

interface WordProps {
  word: LitWord;
  family: string;
  glyph: string;
  fontSize: number;
  lineBox: number;
  padX: number;
  padTop: number;
  padBottom: number;
  color: string;
  selected: boolean;
  selectedBg: string;
  label: string;
  onPick: (key: string) => void;
}

const LitWordView = memo(function LitWordView({
  word,
  family,
  glyph,
  fontSize,
  lineBox,
  padX,
  padTop,
  padBottom,
  color,
  selected,
  selectedBg,
  label,
  onPick,
}: WordProps) {
  const ink = (
    <RNText
      accessibilityLanguage="ar"
      allowFontScaling={false}
      testID={word.marker ? undefined : `lit-ink-${word.location}`}
      style={[
        styles.arabic,
        {
          fontFamily: family,
          fontSize,
          lineHeight: lineBox,
          color,
          paddingHorizontal: padX,
          marginHorizontal: -padX,
          paddingTop: padTop,
          marginTop: -padTop,
          paddingBottom: padBottom,
          marginBottom: -padBottom,
        },
      ]}
    >
      {glyph}
    </RNText>
  );
  if (word.marker) {
    return (
      <View style={styles.word} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ink}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => onPick(word.key)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[styles.word, selected ? { backgroundColor: selectedBg } : null]}
      testID={`lit-word-${word.location}`}
    >
      {ink}
    </Pressable>
  );
});

function Skeleton({ lines, lineBox, leading, colour }: { lines: number; lineBox: number; leading: number; colour: string }) {
  // Page 1 is centred and its lines run short to long and back: echo that so nothing jumps.
  const widths = [0.62, 0.64, 0.87, 0.8, 0.98, 0.69, 0.37];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="lit-skeleton">
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ height: lineBox, marginBottom: i < lines - 1 ? leading : 0, justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ width: `${(widths[i] ?? 0.8) * 100}%`, height: lineBox * 0.36, borderRadius: lineBox, backgroundColor: colour }} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, padding: CARD_PAD, gap: 12 },
  label: { fontFamily: font.uiSemiBold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', textAlign: 'center' },
  block: { width: '100%', overflow: 'visible' },
  line: {
    ...quranLtr,
    width: '100%',
    flexDirection: 'row-reverse',
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  word: { flexShrink: 0, borderRadius: 8 },
  arabic: { textAlign: 'center', writingDirection: 'rtl', includeFontPadding: true },
  unavailable: { fontFamily: font.ui, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 24 },
  // Room for a two-line meaning and the state line, so a tap never pushes the page below it.
  caption: { minHeight: 68, alignItems: 'center', justifyContent: 'center', gap: 2 },
  gloss: { fontFamily: font.display, fontSize: 19, lineHeight: 24, textAlign: 'center' },
  state: { fontFamily: font.uiMedium, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  hint: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  count: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  barWrap: { gap: 8 },
  bar: { flexDirection: 'row', height: 8, gap: 2, borderRadius: 4, overflow: 'hidden' },
  segment: { height: 8 },
  familiar: { fontFamily: font.ui, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});

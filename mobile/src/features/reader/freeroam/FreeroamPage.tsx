import { Fragment, memo, useCallback, useDeferredValue, useMemo, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useA11y } from '../../../ui/a11y';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { glowInkBox, glowInkPad } from '../glowText';
import { useChapters, useVersesByPage } from '../../../api/queries';
import type { Chapter } from '../../../api/types';
import type { TafsirReadingStyle } from '../../../theme/readingStyles';
import { GLOW_HEX } from '../highlight';
import { useSaidWord } from '../recitation';
import { haloStyle, litAyahs, recitedMark, recitedPaint, useWordPalette, type Highlight, type RecitedPaint } from '../wordPaint';
import { withAlpha } from '../../../theme/contrast';
import { MushafPageLayoutProvider, drawnToken, isMushafLineCentered, type MushafMarkStyles, type MushafToken } from '../MushafLines';
import { MushafPageError, MushafPageLines, MushafSurahPanel, emptyPage } from '../MushafPager';
import { mushafEdition } from '../mushafEditions';
import { useMushafHighlights } from '../mushafHighlights';
import { mushafPageColumn } from '../mushafLayout';
import { groupMushafPages, lineStartsSurah, type MushafPage } from '../mushafPages';
import { useMushafStyle, type MushafStyle } from '../mushafStyles';
import { useQcfPageFont } from '../qcfFont';
import { useReaderSettings, type HighlightStyle, type Script } from '../readerSettings';
import { mushafFace } from '../script';
import { parseTajweed, tajweedColour } from '../tajweed';
import { PageDivider } from './PageDivider';
import { reflowTokens, tokenAdvance } from './reflow';
import { getWidthCalibrationVersion, subscribeWidthCalibration } from '../mushafWidths';
import { isFixedPage, isOverview, printedPageHeight, reflowFontSize } from './zoom';
import { ayahBand, type AyahPress } from './ayahBand';
import { quranLtr } from '../../../ui/quranDirection';

/** The fixed page is set on a block this many times as tall as it is wide. Tunable. */
const FIXED_PAGE_ASPECT = 1.5;
/** Side margin of the reflowed text column. */
const REFLOW_SIDE_PAD = 20;
/** Font size of reflowed text at zoom 1. */
const REFLOW_BASE_FONT = 22;
const REFLOW_LINE_RATIO = 1.9;
/** Gap between words on a line that is not stretched to the column. */
const REFLOW_GAP_RATIO = 0.28;
/**
 * The widest a gap may be stretched to fill the column. Zoomed in, a line holds two or three words and
 * stretching it left a hole between them; past this the line is centred with gaps of this size instead.
 */
const REFLOW_MAX_GAP_RATIO = 0.7;

export interface FreeroamPageProps {
  pageNumber: number;
  zoom: number;
  width: number;
  script: Script;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  /** The Recited ayah, glowing in the Glow colour; it wins over the selection. */
  playingVerseKey: string | null;
  startingVerseKey: string | null;
  /** The ayah tapped, the screen y of the tap, and the band of its lines, so a card can open beside it. */
  onVersePress: AyahPress;
  /** A tap on the paper between and around the words, which selects nothing. */
  onBlankPress?: () => void;
  /** The ayah the reader tapped, highlighted whole. */
  selectedVerseKey?: string | null;
  fontScale?: number;
  fadeMs?: number;
  /**
   * On or next to the page being read. Such a page takes a new zoom at once; the others take it in
   * a background render React can interrupt, so a pinch's release only waits for what is on screen.
   */
  urgent?: boolean;
}

/**
 * One printed page of the continuous scroll, followed by its divider. At minimum zoom it is the
 * fixed 15-line Mushaf page; zoomed in, the same words are broken into new lines to fit.
 */
export const FreeroamPage = memo(function FreeroamPage(incoming: FreeroamPageProps) {
  const deferredZoom = useDeferredValue(incoming.zoom);
  const props = incoming.urgent === false ? { ...incoming, zoom: deferredZoom } : incoming;
  const { pageNumber, zoom, width, script, tajweed, fontScale = 1, selectedVerseKey = null } = props;
  const style = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const glowColour = useReaderSettings((s) => s.glowColour);
  const words = useMushafHighlights((state) => state.words);
  const ayahs = useMushafHighlights((state) => state.ayahs);
  const toggleAyah = useMushafHighlights((state) => state.toggleAyah);
  const markerColour = useMushafHighlights((state) => state.colour);
  const { data: chapters } = useChapters();
  const query = useVersesByPage(pageNumber, undefined, mushafEdition(script), { arabicOnly: true });
  const fixed = isFixedPage(zoom);

  const page = useMemo(() => {
    const grouped = groupMushafPages(query.data ?? [], script);
    return grouped.find((entry) => entry.pageNumber === pageNumber) ?? emptyPage(pageNumber);
  }, [query.data, pageNumber, script]);
  const byChapter = useMemo(() => {
    const map = new Map<number, Chapter>();
    chapters?.forEach((entry) => map.set(entry.id, entry));
    return map;
  }, [chapters]);
  const { hl, markStyles } = useWordPalette('page', props.readerStyle, props.highlightStyle);
  const qcfFamily = useQcfPageFont(pageNumber, fixed && script === 'uthmani' && !tajweed);

  const loading = Boolean(query.isLoading && page.lines.length === 0);
  // Nothing came back and nothing is saved: say so in the page's own space, so the scroll keeps its place.
  const failed = Boolean(query.isError && page.lines.length === 0);
  const { reduceMotion } = useA11y();
  // A page that had to wait for its words fades in; one already cached appears at once.
  const entering = reduceMotion || !query.isFetchedAfterMount ? undefined : FadeIn.duration(220);
  return (
    // The words claim their own taps first, so this only hears the margins and the gaps between lines.
    // Not an accessibility element: VoiceOver reads the words inside, not one big button.
    <Pressable
      testID={`freeroam-page-${pageNumber}`}
      accessible={false}
      onPress={props.onBlankPress}
      disabled={!props.onBlankPress}
      style={{ width, backgroundColor: style.page }}
    >
      {failed ? (
        <View style={{ height: printedPageHeight(zoom, width * FIXED_PAGE_ASPECT) }}>
          <MushafPageError pageNumber={pageNumber} style={style} compact={isOverview(zoom)} onRetry={query.refetch} />
        </View>
      ) : loading ? (
        <PageSkeleton height={printedPageHeight(zoom, width * FIXED_PAGE_ASPECT)} lines={mushafEdition(script).gridLines} colour={style.rule} />
      ) : fixed ? (
        <Animated.View key="fixed" entering={entering}>
        <FixedPage
          {...props}
          fontScale={fontScale}
          page={page}
          byChapter={byChapter}
          style={style}
          hl={hl}
          markStyles={markStyles}
          qcfFamily={qcfFamily}
          words={words}
          ayahs={litAyahs(ayahs, selectedVerseKey, markerColour, props.playingVerseKey, recitedMark(glowColour))}
          toggleAyah={toggleAyah}
        />
        </Animated.View>
      ) : (
        <Animated.View key="reflow" entering={entering}>
          <ReflowedPage {...props} page={page} byChapter={byChapter} style={style} hl={hl} selectionTint={withAlpha(GLOW_HEX[markerColour], 0.22)} />
        </Animated.View>
      )}
      <PageDivider pageNumber={pageNumber} compact={isOverview(zoom)} />
    </Pressable>
  );
});

/** Faint ruled lines where a page's text will sit, so the scroll never shows an empty hole. */
function PageSkeleton({ height, lines, colour }: { height: number; lines: number; colour: string }) {
  const pitch = height / (lines + 1);
  return (
    <View testID="freeroam-page-skeleton" style={{ height, paddingHorizontal: 22, paddingTop: pitch * 0.6 }}>
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ height: pitch, justifyContent: 'center' }}>
          <View style={[styles.skeletonLine, { backgroundColor: colour, width: i === lines - 1 ? '58%' : '100%' }]} />
        </View>
      ))}
    </View>
  );
}

type FixedProps = FreeroamPageProps & {
  fontScale: number;
  page: MushafPage;
  byChapter: Map<number, Chapter>;
  style: MushafStyle;
  hl: Highlight;
  markStyles: MushafMarkStyles;
  qcfFamily: string | null;
  words: ReturnType<typeof useMushafHighlights.getState>['words'];
  ayahs: ReturnType<typeof useMushafHighlights.getState>['ayahs'];
  toggleAyah: (verseKey: string) => void;
};

/** The printed page, exactly as the Mushaf layout sets it, without the book's chrome. */
function FixedPage(p: FixedProps) {
  const userFontScale = useReaderSettings((s) => s.fontScale);
  const face = mushafFace(p.script);
  // In the overview the page is set shorter, so its lines shrink and several pages share a screen.
  const blockHeight = printedPageHeight(p.zoom, Math.round(p.width * FIXED_PAGE_ASPECT));
  const { containerWidth, horizontalPad } = mushafPageColumn({
    pageWidth: p.width,
    horizontalInset: 0,
    blockHeight,
    lineRatio: face.lineRatio,
    script: p.script,
    userScale: userFontScale,
    gridLines: mushafEdition(p.script).gridLines,
  });
  const headers = useMemo(() => p.page.lines.filter((line) => lineStartsSurah(line)).length, [p.page.lines]);
  return (
    <View testID={`freeroam-fixed-block-${p.pageNumber}`} style={{ height: blockHeight }}>
      <MushafPageLayoutProvider
        fontScale={p.fontScale}
        script={p.script}
        tajweed={p.tajweed}
        face={face}
        qcfFamily={p.qcfFamily}
        items={p.page.lines}
        blockHeight={blockHeight}
        headers={headers}
        containerWidth={containerWidth}
      >
        <MushafPageLines
          page={p.page}
          chapter={p.page.chapterIds[0] ?? 1}
          byChapter={p.byChapter}
          style={p.style}
          hl={p.hl}
          markStyles={p.markStyles}
          showBismillah
          fontScale={p.fontScale}
          horizontalPad={horizontalPad}
          script={p.script}
          tajweed={p.tajweed}
          readerStyle={p.readerStyle}
          highlightStyle={p.highlightStyle}
          fadeMs={p.fadeMs ?? 0}
          startingVerseKey={p.startingVerseKey}
          words={p.words}
          ayahs={p.ayahs}
          toggleAyah={p.toggleAyah}
          onAyahPress={p.onVersePress}
        />
      </MushafPageLayoutProvider>
    </View>
  );
}

interface Segment {
  /** The surah whose banner opens this run of lines, if one starts it. */
  surahId: number | null;
  tokens: MushafToken[];
  centred: boolean;
}

/** Splits a page at each surah start so a banner sits where the surah begins. */
function segmentsOf(page: MushafPage): Segment[] {
  const out: Segment[] = [];
  let current: Segment | null = null;
  for (const line of page.lines) {
    const startToken = line.tokens.find((t) => !t.marker && t.verseNumber === 1 && t.key.endsWith(':1:1'));
    if (lineStartsSurah(line) && startToken) {
      current = { surahId: Number(startToken.verseKey.split(':')[0]), tokens: [], centred: true };
      out.push(current);
    } else if (!current) {
      current = { surahId: null, tokens: [], centred: true };
      out.push(current);
    }
    current.tokens.push(...line.tokens);
    if (!isMushafLineCentered(line.pageNumber, line.lineNumber)) current.centred = false;
  }
  return out;
}

type ReflowedSegment = Segment & { lines: MushafToken[][] };

/**
 * A page's line breaks at each size it has been shown at, so pinching back to a recent zoom, or a
 * recycled cell showing the page again, costs a lookup instead of re-measuring every word. Keyed on
 * the page object, so a page whose words reload is measured afresh and the old entry is collected.
 */
const reflowCache = new WeakMap<MushafPage, Map<string, ReflowedSegment[]>>();
/** Sizes kept per page; readers settle on a few, and each entry is only arrays of existing tokens. */
const REFLOW_SIZES_KEPT = 6;

export function reflowedSegments(page: MushafPage, family: string, fontSize: number, columnWidth: number, tajweed: boolean): ReflowedSegment[] {
  let sizes = reflowCache.get(page);
  if (!sizes) {
    sizes = new Map();
    reflowCache.set(page, sizes);
  }
  const key = `${family}|${fontSize}|${columnWidth}|${tajweed ? 1 : 0}`;
  const hit = sizes.get(key);
  if (hit) {
    // Most recently used last, so the oldest size is the one to drop.
    sizes.delete(key);
    sizes.set(key, hit);
    return hit;
  }
  const segments = segmentsOf(page).map((segment) => ({
    ...segment,
    lines: reflowTokens(segment.tokens, { family, fontSize, columnWidth, tajweed }),
  }));
  sizes.set(key, segments);
  if (sizes.size > REFLOW_SIZES_KEPT) sizes.delete(sizes.keys().next().value as string);
  return segments;
}

/**
 * The ayahs on each line of a page as it is drawn at this zoom and width, top to bottom: the reflowed lines,
 * which are not the printed ones. For finding how far down its page an ayah is.
 */
export function reflowedLineKeys(page: MushafPage, script: Script, zoom: number, width: number, tajweed: boolean): string[][] {
  const segments = reflowedSegments(page, mushafFace(script).family, reflowFontSize(zoom, REFLOW_BASE_FONT), width - 2 * REFLOW_SIDE_PAD, tajweed);
  return segments.flatMap((segment) => segment.lines.map((line) => line.map((token) => token.verseKey)));
}

/**
 * The gap between the words of one reflowed line. A line stretched to the column shares its spare width
 * between its words; when that would open gaps wider than REFLOW_MAX_GAP_RATIO (or the line is one word)
 * it is `loose`: centred, with gaps of that size.
 */
export function reflowLineGap(spare: number, words: number, fontSize: number, justify: boolean): { gap: number; loose: boolean } {
  if (!justify) return { gap: fontSize * REFLOW_GAP_RATIO, loose: false };
  const most = fontSize * REFLOW_MAX_GAP_RATIO;
  const stretched = words > 1 ? Math.max(0, spare / (words - 1)) : Infinity;
  return stretched > most ? { gap: most, loose: true } : { gap: stretched, loose: false };
}

function ReflowedPage({
  page,
  byChapter,
  style,
  width,
  zoom,
  script,
  tajweed,
  readerStyle,
  highlightStyle,
  playingVerseKey,
  selectedVerseKey = null,
  hl,
  selectionTint,
  onVersePress,
}: FreeroamPageProps & {
  page: MushafPage;
  byChapter: Map<number, Chapter>;
  style: MushafStyle;
  hl: Highlight;
  selectionTint: string;
}) {
  // The Recited ayah wears the reader's Glow setting: a filled box, or a soft band with glowing letters.
  const recited = useMemo(() => recitedPaint(hl, highlightStyle), [highlightStyle, hl]);
  const face = mushafFace(script);
  const fontSize = reflowFontSize(zoom, REFLOW_BASE_FONT);
  const columnWidth = width - 2 * REFLOW_SIDE_PAD;
  // Moves when a width table finishes loading (or is calibrated), so the lines are reflowed with it.
  const widthsVersion = useSyncExternalStore(subscribeWidthCalibration, getWidthCalibrationVersion, getWidthCalibrationVersion);
  const segments = useMemo(
    () => {
      void widthsVersion;
      return reflowedSegments(page, face.family, fontSize, columnWidth, tajweed);
    },
    [page, face.family, fontSize, columnWidth, tajweed, widthsVersion],
  );
  // Every reflowed line's ayahs, top to bottom, so a tap knows how far its ayah runs.
  const lineKeys = useMemo(() => segments.flatMap((s) => s.lines.map((line) => line.map((t) => t.verseKey))), [segments]);
  const pitch = fontSize * REFLOW_LINE_RATIO + StyleSheet.hairlineWidth;
  const onWordPress = useCallback(
    (verseKey: string, pageY: number | undefined, line: number) =>
      onVersePress(verseKey, pageY, pageY === undefined ? undefined : ayahBand(lineKeys, line, verseKey, pitch, pageY)),
    [onVersePress, lineKeys, pitch],
  );
  let lineIndex = 0;
  return (
    <View testID={`freeroam-reflow-${page.pageNumber}`} style={{ paddingHorizontal: REFLOW_SIDE_PAD }}>
      {segments.map((segment, segmentIndex) => {
        const meta = segment.surahId ? byChapter.get(segment.surahId) : undefined;
        return (
          <Fragment key={`${segmentIndex}-${segment.surahId ?? 'cont'}`}>
            {segment.surahId !== null && (
              <MushafSurahPanel
                chapter={meta}
                chapterId={segment.surahId}
                showBismillah={segment.surahId !== 1 && segment.surahId !== 9 && (meta?.bismillahPre ?? true)}
                fit={null}
                family={face.family}
                script={script}
                style={style}
              />
            )}
            {segment.lines.map((line, i) => {
              const last = i === segment.lines.length - 1;
              const justify = !last && !segment.centred;
              const key = lineIndex++;
              // The space between words, so a lit ayah can be painted across it as one band.
              const spare = columnWidth - line.reduce((sum, token) => sum + tokenAdvance(token, face.family, fontSize, tajweed), 0);
              const { gap, loose } = reflowLineGap(spare, line.length, fontSize, justify);
              return (
                <View
                  key={`${page.pageNumber}-${key}`}
                  testID={`freeroam-line-${page.pageNumber}-${key}`}
                  style={[
                    styles.line,
                    {
                      justifyContent: justify && !loose ? 'space-between' : 'center',
                      minHeight: fontSize * REFLOW_LINE_RATIO,
                      gap: justify && !loose ? 0 : gap,
                      // Each reflowed line sits on a faint rule, like ruled paper.
                      borderBottomColor: style.rule,
                    },
                  ]}
                >
                  {line.map((token, index) => {
                    const lit = (t: MushafToken | undefined) => !!t && (t.verseKey === playingVerseKey || t.verseKey === selectedVerseKey);
                    const joins = (other: MushafToken | undefined) => lit(token) && !!other && other.verseKey === token.verseKey;
                    return (
                      <ReflowWord
                        key={token.key}
                        token={token}
                        family={face.family}
                        fontSize={fontSize}
                        tajweed={tajweed}
                        readerStyle={readerStyle}
                        style={style}
                        playing={token.verseKey === playingVerseKey}
                        selected={token.verseKey === selectedVerseKey}
                        selectionTint={selectionTint}
                        recited={recited}
                        // Lines run right to left: the earlier word is on the right, the later on the left.
                        bridgeRight={joins(line[index - 1]) ? gap / 2 : 0}
                        bridgeLeft={joins(line[index + 1]) ? gap / 2 : 0}
                        line={key}
                        onPress={onWordPress}
                      />
                    );
                  })}
                </View>
              );
            })}
          </Fragment>
        );
      })}
    </View>
  );
}

const ReflowWord = memo(function ReflowWord({
  token,
  family,
  fontSize,
  tajweed,
  readerStyle,
  style,
  playing,
  selected,
  selectionTint,
  recited,
  bridgeRight,
  bridgeLeft,
  line,
  onPress,
}: {
  token: MushafToken;
  family: string;
  fontSize: number;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  style: MushafStyle;
  playing: boolean;
  selected: boolean;
  selectionTint: string;
  /** How the Recited ayah is lit: its wash, and the letter glow when the Glow setting is 'glow'. */
  recited: RecitedPaint;
  /** How far the highlight reaches across the gap to a neighbour of the same ayah. */
  bridgeRight: number;
  bridgeLeft: number;
  /** The word's line on the page, counted from the top. */
  line: number;
  onPress: (verseKey: string, pageY: number | undefined, line: number) => void;
}) {
  const drawn = drawnToken(token, tajweed, family);
  const segments =
    !token.marker && tajweed && token.word.textTajweed ? parseTajweed(token.word.textTajweed) : null;
  // With a word-timed reciter, the word being said is picked out inside the lit ayah, as in Study.
  // Only the playing ayah's words subscribe to the word, so the rest of the page never re-renders.
  const ayahWord = useSaidWord(token.verseKey, playing && !token.marker);
  const sayingWord = ayahWord !== null && ayahWord === token.word.position;
  // Without word timing the whole ayah glows; with it, only the word being said does.
  const glowing = playing && !!recited.glow && (ayahWord === null || sayingWord);
  const color = token.marker
    ? style.medallion
    : sayingWord
      ? recited.accent
      : glowing && recited.glow
        ? recited.glow.color
        : style.ink;
  return (
    <Pressable
      testID={`freeroam-word-${token.key}`}
      onPress={(e) => onPress(token.verseKey, e.nativeEvent.pageY, line)}
      style={[
        styles.word,
        (playing || selected) && {
          backgroundColor: playing ? recited.background : selectionTint,
          // The padding and the matching negative margin cancel, so lighting a word never moves it.
          paddingLeft: bridgeLeft,
          marginLeft: -bridgeLeft,
          paddingRight: bridgeRight,
          marginRight: -bridgeRight,
          borderTopLeftRadius: bridgeLeft ? 0 : 8,
          borderBottomLeftRadius: bridgeLeft ? 0 : 8,
          borderTopRightRadius: bridgeRight ? 0 : 8,
          borderBottomRightRadius: bridgeRight ? 0 : 8,
        },
      ]}
    >
      <Text
        accessibilityLanguage="ar"
        allowFontScaling={false}
        style={[styles.arabic, { fontFamily: drawn.family, fontSize, lineHeight: fontSize * REFLOW_LINE_RATIO, color }, recited.glow ? glowInkBox(glowInkPad(recited.glow)) : null, glowing && recited.glow ? haloStyle(recited.glow) : null]}
      >
        {segments
          ? segments.map((segment, index) => (
              <Text
                key={`${index}-${segment.text}`}
                style={segment.rule ? { color: tajweedColour(segment.rule, readerStyle, style.page) } : undefined}
              >
                {segment.text}
              </Text>
            ))
          : drawn.text}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  skeletonLine: { height: 7, borderRadius: 4, alignSelf: 'flex-end', opacity: 0.55 },
  line: { ...quranLtr, width: '100%', flexDirection: 'row-reverse', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  word: { flexShrink: 0 },
  arabic: { textAlign: 'center', writingDirection: 'rtl', includeFontPadding: true },
});

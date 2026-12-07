import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type PropsWithChildren } from 'react';
import { openAyah, openWord } from './ayahActions';
import { PixelRatio, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AccessibleText } from '../../ui/AccessibleText';
import Animated from 'react-native-reanimated';
import type { Verse, Word } from '../../api/types';
import { type TafsirReadingStyle } from '../../theme/readingStyles';
import { withAlpha } from '../../theme/contrast';
import { arabicFace, wordText } from './script';
import { mushafEdition } from './mushafEditions';
import {
  fitMushafPageBox,
  fitQcfPageBox,
  MUSHAF_MAX_FONT,
  MUSHAF_WORD_GAP_RATIO,
  MUSHAF_CHROME_MAX_FONT_SCALE,
  mushafFallbackMaxFont,
  mushafInkPad,
  mushafInkPadY,
  type MushafLineFit,
  type MushafPageFit,
} from './mushafLayout';
import { QCF_INK_OVERHANG_EM } from './qcfInkOverhang';
import { wordGeometry } from './geometry';
import { parseTajweed, tajweedColour } from './tajweed';
import { GLOW_HEX, markStyle, wordFadeMs, type MarkColour } from './highlight';
import { AnimatedGlowText, glowInkPad, glowTextStyle, nearRecited } from './glowText';
import { useIsDimmed, usePositionNear, useRecitedAmong } from './recitation';
import { pageWordBackground, tajweedGround, useWordPalette, type Highlight, type WordMarkStyles } from './wordPaint';
import { useMushafStyle, type MushafStyle } from './mushafStyles';
import { useAyahSelection, useSelectedOnLine } from './ayahSelection';
import { pageText } from './text/page';
import { isMushafLineCentered } from './mushafCentredLines';
import { getWidthCalibrationVersion, mushafWidth, subscribeWidthCalibration } from './mushafWidths';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';
import { measureAndReport, type Measurable } from './follow';
import { markTipSeen } from '../../state/tips';
import { quranLtr } from '../../ui/quranDirection';

/**
 * Arabic words never use a Latin UI font, so `AccessibleText` (which subscribes to the Bold Text
 * setting and flattens styles for every instance) adds nothing here — only cost. ~1000 words are
 * mounted per page, so a plain native Text removes a subscription and a flatten per word. The
 * surface is animated only on iOS, where the colour cross-fade is actually applied; on Android a
 * Reanimated wrapper per word was pure overhead (only the four styles below are animated).
 */
const WordSurface = Platform.OS === 'ios' ? Animated.View : View;

export type MushafMarkStyles = WordMarkStyles;

export interface MushafToken {
  key: string;
  word: Word;
  verseKey: string;
  verseNumber: number;
  marker: boolean;
  text: string;
  /** KFGQPC QCF V2 page-font glyph sequence, when provided by Quran Foundation. */
  codeV2?: string;
  sequence: number;
}

export interface MushafLineItem {
  type: 'line';
  key: string;
  pageNumber: number;
  lineNumber: number;
  tokens: MushafToken[];
  verseKeys: string[];
  firstVerseNumber: number;
}

export interface MushafPageItem {
  type: 'footer';
  key: string;
  pageNumber: number;
}

export type MushafItem = MushafLineItem | MushafPageItem;

/** Makes a virtual Madani page: one list row per printed line, with explicit page separators. */
export function groupMushafLines(verses: readonly Verse[], script: Script = 'uthmani'): MushafItem[] {
  const groups = new Map<string, MushafLineItem>();
  verses.forEach((verse, verseIndex) => {
    const words = verse.words.filter((word) => word.charType === 'word');
    const ends = verse.words.filter((word) => word.charType === 'end');
    const add = (word: Word, marker: boolean, sequence: number) => {
      const pageNumber = word.pageNumber ?? verse.pageNumber;
      const lineNumber = word.lineNumber ?? 1;
      const key = `${pageNumber}:${lineNumber}`;
      let line = groups.get(key);
      if (!line) {
        line = {
          type: 'line',
          key: `line-${key}`,
          pageNumber,
          lineNumber,
          tokens: [],
          verseKeys: [],
          firstVerseNumber: verse.verseNumber,
        };
        groups.set(key, line);
      }
      if (!line.verseKeys.includes(verse.verseKey)) line.verseKeys.push(verse.verseKey);
      line.tokens.push({
        key: marker ? `${verse.verseKey}:end` : word.location,
        word,
        verseKey: verse.verseKey,
        verseNumber: verse.verseNumber,
        marker,
        text: marker ? ayahMarker(wordText(word, script), verse.verseNumber) : wordText(word, script),
        ...(word.codeV2 ? { codeV2: word.codeV2 } : {}),
        sequence,
      });
    };
    words.forEach((word, i) => add(word, false, verseIndex * 100000 + (word.position || i + 1)));
    if (ends.length) {
      const end = ends[0];
      add(end, true, verseIndex * 100000 + (end.position || words.length + 1));
    } else if (words.length) {
      const last = words[words.length - 1];
      const marker = { ...last, charType: 'end', textUthmani: '', textImlaei: '', textIndopak: '', codeV2: undefined, location: `${verse.verseKey}:end` };
      add(marker, true, verseIndex * 100000 + (last.position || words.length) + 0.5);
    }
  });

  const lines = [...groups.values()].sort((a, b) => a.pageNumber - b.pageNumber || a.lineNumber - b.lineNumber);
  const result: MushafItem[] = [];
  let previousPage: number | null = null;
  for (const line of lines) {
    line.tokens.sort((a, b) => a.sequence - b.sequence);
    if (line.pageNumber !== previousPage) {
      if (previousPage !== null) result.push({ type: 'footer', key: `footer-${previousPage}`, pageNumber: previousPage });
      previousPage = line.pageNumber;
    }
    result.push(line);
  }
  if (previousPage !== null) result.push({ type: 'footer', key: `footer-${previousPage}`, pageNumber: previousPage });
  return result;
}

function arabicIndic(n: number) {
  return String(n).replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)));
}

function ayahMarker(source: string, verseNumber: number) {
  const text = source.trim();
  if (text.includes('۝')) return /[٠-٩0-9]/.test(text) ? text : `${text}${arabicIndic(verseNumber)}`;
  return `۝${arabicIndic(verseNumber)}`;
}

const MUSHAF_MIN_FONT_RATIO = 0.65;

export { isMushafLineCentered };

/**
 * Converts Tanzil `text_uthmani` codepoints to KFGQPC `UthmanicHafs` codepoints.
 * In `UthmanicHafs1Ver18.ttf`:
 * - Arabic-Indic digits automatically ligate into an ornate ayah medallion, while `U+06DD` (`۝`)
 *   is a separate empty medallion; stripping `۝` from markers avoids double medallions.
 * - `U+06E1` (`ۡ`) is the Quranic sukun, whereas `U+0652` (`ْ`) is the silent rounded zero and
 *   `U+06DF` (`۟`) is unmapped (`.notdef` dotted circle).
 */
export function uthmanicHafsText(text: string, marker = false): string {
  if (marker) return text.replace(/\u06dd/g, '').trim() || text;
  if (/\u06e1/.test(text)) return text.replace(/&gt;|&lt;/g, '');
  return text
    .replace(/&gt;|&lt;/g, '')
    .replace(/\u0652/g, '\u06e1')
    .replace(/\u06df/g, '\u0652')
    .replace(/\u064b\u06ed/g, '\u0657')
    .replace(/\u064c\u06ed/g, '\u065e')
    .replace(/\u064d\u06ed/g, '\u0650\u06ed')
    .replace(/\u064d\u06e2/g, '\u0656')
    .replace(/\u064c\u06e2/g, '\u064f\u06e2')
    .replace(/\u064b\u06e2/g, '\u064e\u06e2')
    .replace(/\u0640\u0670/g, '\u0670')
    .replace(/\u0640\u0654\u064e\u0627/g, '\u0623\u0653')
    .replace(/ +([\u06d6-\u06dc])/g, '$1');
}

/**
 * Normalizes Quran.com `text_indopak` strings for `NotoNastaliqUrdu.ttf`:
 * - Strips proprietary PUA codepoints (`U+E000..U+F8FF`) and zero-width BOM/space artifacts so no
 *   `.notdef` tofu boxes appear on iOS or Android.
 * - Maps `U+06E4` (small high madda) -> `U+0653` (combining maddah), `U+06AA` -> `U+06A9` (Nastaliq kaf),
 *   `U+FE8E` -> `U+0627` (alif), `U+0674` -> `U+0654` (hamza above), `U+06DF` -> `U+06E0`, and
 *   waqf signs `U+06D6..U+06DC` -> `U+0615` (IndoPak small high tah), achieving 100% cmap coverage.
 */
export function nastaliqText(text: string): string {
  return text
    .replace(/[\uE000-\uF8FF\uFEFF\u2002\u2003\u200B\u200C\u200D\u200E\u200F]/g, '')
    .replace(/\u06E4/g, '\u0653')
    .replace(/\u06AA/g, '\u06A9')
    .replace(/\uFE8E/g, '\u0627')
    .replace(/\u0674/g, '\u0654')
    .replace(/\u06DF/g, '\u06E0')
    .replace(/[\u06D6-\u06DC]/g, '\u0615')
    .replace(/[\u06E2\u06ED\u06E8\u06E6\u06EB]/g, '')
    .trim() || text;
}

export function formatScriptText(text: string, family: string, marker = false): string {
  if (marker || family === 'UthmanicHafs') return uthmanicHafsText(text, marker);
  if (family === 'NotoNastaliqUrdu') return nastaliqText(text);
  return text;
}

interface MushafLayoutContextValue {
  measureKey: string;
  /** The face the page is set in; widths and drawing must use the same one. */
  family: string;
  /** Loaded QCF V2 page font family when active for this page, else null. */
  qcfFamily: string | null;
  lineRatio?: number;
  /** The page set to its grid, or null until its geometry is known. */
  pageFit: (pageNumber: number) => MushafPageFit | null;
  /** One line's size, word gap and justification. */
  lineFit: (pageNumber: number, lineKey: string) => MushafLineFit | null;
}

const MushafLayoutContext = createContext<MushafLayoutContextValue | null>(null);

/** The page's fit, for the container that sets the lines on the grid. */
export function useMushafLayout() {
  return useContext(MushafLayoutContext);
}

export function MushafPageLayoutProvider({
  fontScale,
  script,
  tajweed,
  items,
  children,
  blockHeight,
  headers = 0,
  face: faceProp,
  qcfFamily: qcfFamilyProp = null,
  containerWidth = 0,
}: PropsWithChildren<{
  fontScale: number;
  script: Script;
  tajweed: boolean;
  items: readonly MushafItem[];
  /** Height of the text block, so a short page can be set on the same block as a full one. */
  blockHeight?: number;
  /** Surah panels on the page; each takes its own share of the grid above the lines. */
  headers?: number;
  /** Overrides the reader face; printed pages pass the Madinah-mushaf face. */
  face?: { family: string; lineRatio?: number };
  /** Loaded KFGQPC QCF V2 page font family when available; null falls back to `face`. */
  qcfFamily?: string | null;
  /** Width of the lines box, passed down deterministically (no per-line onLayout). */
  containerWidth?: number;
}>) {
  const face = faceProp ?? arabicFace(script);
  const edition = mushafEdition(script);
  const baseFont = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false).arabicFont;
  const lineRatio = face.lineRatio
    ?? wordGeometry(fontScale, PixelRatio.getFontScale(), script, false).arabicLine / baseFont;
  const calibrationVersion = useSyncExternalStore(
    subscribeWidthCalibration,
    getWidthCalibrationVersion,
    getWidthCalibrationVersion,
  );
  const lines = useMemo(() => items.filter((item): item is MushafLineItem => item.type === 'line'), [items]);
  const linesByPage = useMemo(() => {
    const result: Record<number, MushafLineItem[]> = {};
    lines.forEach((line) => (result[line.pageNumber] ??= []).push(line));
    return result;
  }, [lines]);

  // QCF V2 activates only when the page font is loaded, tajweed colours are off (QCF V2 glyphs
  // are single-colour outlines), and every token on the page carries a valid `codeV2` glyph.
  const canUseQcf = useMemo(() => {
    if (!qcfFamilyProp || tajweed || lines.length === 0) return false;
    return lines.every((line) => line.tokens.every((t) => !!t.codeV2));
  }, [qcfFamilyProp, tajweed, lines]);

  const activeQcfFamily = canUseQcf ? qcfFamilyProp : null;
  const measureKey = `${activeQcfFamily ?? face.family}:${tajweed ? 'tajweed' : 'plain'}`;

  /**
   * Every measured page, set to the grid: one font size, one exact word gap per line, and the
   * leading that gives a short page the same block as a full one.
   */
  const fits = useMemo(() => {
    void calibrationVersion;
    const result: Record<number, MushafPageFit> = {};
    if (containerWidth <= 0) return result;
    Object.entries(linesByPage).forEach(([rawPageNumber, pageLines]) => {
      const pageNumber = Number(rawPageNumber);
      if (pageLines.length === 0) return;
      if (activeQcfFamily) {
        const rawFit = fitQcfPageBox({
          pageNumber,
          lines: pageLines.map((line) => ({
            key: line.key,
            words: line.tokens.length,
            centered: edition.centresPrintedShortLines && isMushafLineCentered(line.pageNumber, line.lineNumber),
          })),
          headers,
          availableWidth: containerWidth,
          availableHeight: blockHeight,
          // QCF V2 glyphs are slightly more compact per em than UthmanicHafs; allow larger tablets to scale cleanly.
          maxFontSize: Math.max(baseFont * 1.15, containerWidth > 440 ? Math.min(MUSHAF_MAX_FONT, containerWidth / 15) : 0),
        });
        result[pageNumber] = rawFit;
        return;
      }
      const inputs: { key: string; widths: number[]; centered: boolean }[] = [];
      for (const line of pageLines) {
        const widths = line.tokens.map((token) => {
          const drawn = drawnToken(token, tajweed, face.family);
          return mushafWidth(drawn.family, drawn.text);
        });
        if (widths.some((width) => width <= 0)) return;
        inputs.push({
          key: line.key,
          widths,
          centered: edition.centresPrintedShortLines && isMushafLineCentered(line.pageNumber, line.lineNumber),
        });
      }
      if (inputs.length === 0) return;
      const maxFallbackFont = mushafFallbackMaxFont(containerWidth, baseFont);
      const rawFit = fitMushafPageBox({
        lines: inputs,
        headers,
        availableWidth: containerWidth,
        availableHeight: blockHeight,
        gridLines: edition.gridLines,
        lineRatio,
        // The reader's size is the page's ceiling: a short page is never set larger than a full one.
        maxFontSize: maxFallbackFont,
        minFontSize: baseFont * MUSHAF_MIN_FONT_RATIO,
      });
      result[pageNumber] = rawFit;
    });
    return result;
  }, [activeQcfFamily, baseFont, blockHeight, calibrationVersion, containerWidth, edition, face.family, headers, lineRatio, linesByPage, tajweed]);

  const pageFit = useCallback((pageNumber: number) => fits[pageNumber] ?? null, [fits]);

  const lineFit = useCallback((pageNumber: number, lineKey: string) => (
    fits[pageNumber]?.lines.find((line) => line.key === lineKey) ?? null
  ), [fits]);

  const value = useMemo(
    () => ({ measureKey, family: face.family, qcfFamily: activeQcfFamily, lineRatio: face.lineRatio, pageFit, lineFit }),
    [measureKey, face.family, activeQcfFamily, face.lineRatio, pageFit, lineFit],
  );

  return (
    <MushafLayoutContext.Provider value={value}>
      {children}
    </MushafLayoutContext.Provider>
  );
}

interface MushafLineProps {
  item: MushafLineItem;
  fontScale: number;
  script: Script;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  fadeMs: number;
  startingVerseKey: string | null;
  /** Marker-pen colours by word location, from the Mushaf highlighter. */
  marks?: Readonly<Record<string, MarkColour>>;
  /** Marker-pen colours by ayah key. */
  ayahMarks?: Readonly<Record<string, MarkColour>>;
  /** Words under an in-progress drag, tinted before the mark is committed. */
  preview?: ReadonlySet<string>;
  /** Tapping an ayah number toggles the ayah's mark. Kept stable so MushafWord's memo holds. */
  onMarkerPress?: (verseKey: string) => void;
  /** When given, tapping any word or ayah number calls this instead of opening the word sheet. Kept stable. */
  /** With the tap's screen y, for chrome that opens beside the ayah (Free roam's Translation card). */
  onAyahPress?: (verseKey: string, pageY?: number) => void;
  /** Colour of the ornate ayah medallion (from the Mushaf style). */
  medallionColor?: string;
  /** The single active word (`verseKey:position`), scoped to this line so unaffected lines skip re-render. */
  activeWordKey?: string | null;
  /** Precomputed per-page Mushaf style (avoids 15x store subscriptions per page). */
  mushafStyle?: MushafStyle;
  /** Precomputed per-page highlight palette. */
  hl?: Highlight;
  /** Precomputed per-page mark tint styles. */
  markStyles?: MushafMarkStyles;
}

export const MushafLine = memo(function MushafLine({
  item,
  fontScale,
  script,
  tajweed,
  readerStyle,
  highlightStyle,
  fadeMs,
  startingVerseKey,
  marks,
  ayahMarks,
  preview,
  onMarkerPress,
  onAyahPress,
  medallionColor,
  activeWordKey,
  mushafStyle: mushafStyleProp,
  hl: hlProp,
  markStyles: markStylesProp,
}: MushafLineProps) {
  const storedMushafStyle = useReaderSettings((s) => (mushafStyleProp ? undefined : s.mushafStyle));
  const storedStyle = useMushafStyle(storedMushafStyle);
  const mushafStyle = mushafStyleProp ?? storedStyle;
  // A page hands its palette down so fifteen lines share one; a line on its own works out the same one.
  const palette = useWordPalette('page', readerStyle, highlightStyle);
  const hl = hlProp ?? palette.hl;
  const markStyles = markStylesProp ?? palette.markStyles;
  // Glow lights the recited ayah's letters (the Mushaf follows ayah by ayah). Each line asks only
  // about its own ayahs, so the rest of the page does not re-render as the recitation moves.
  const glowMode = highlightStyle === 'glow';
  const nearKey = usePositionNear(item.verseKeys, glowMode);
  const litKey = useRecitedAmong(item.verseKeys, glowMode);
  // The ayah the reader tapped, if it sits on this line: only its lines repaint when it changes.
  const selectedKey = useSelectedOnLine(item.verseKeys);

  const geometry = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false);
  const layout = useContext(MushafLayoutContext);
  const family = layout?.family ?? arabicFace(script).family;
  const qcfFamily = layout?.qcfFamily ?? null;
  const lineRatio = layout?.lineRatio ?? geometry.arabicLine / geometry.arabicFont;
  const fit = layout?.pageFit(item.pageNumber) ?? null;
  const line = layout?.lineFit(item.pageNumber, item.key) ?? null;
  const fontSize = fit?.fontSize ?? geometry.arabicFont;
  const lineHeight = fit?.lineBox ?? geometry.arabicFont * lineRatio;
  // In QCF V2 mode, inter-word spacing is encoded in the glyph sidebearings themselves; in
  // UthmanicHafs fallback mode, space-between distributes spare width cleanly without a rigid floor.
  const aligned = line?.align === 'justify';
  const gap = aligned || qcfFamily ? undefined : fontSize * MUSHAF_WORD_GAP_RATIO;
  const alignment = aligned ? 'space-between' : 'center';

  return (
    <View
      testID={item.key}
      style={[styles.line, {
        minHeight: lineHeight,
        gap,
        justifyContent: alignment,
      }]}
    >
      {item.tokens.map((token) => {
        const colour = marks?.[token.word.location] ?? ayahMarks?.[token.verseKey];
        return (
          <MushafWord
            key={token.key}
            token={token}
            family={family}
            qcfFamily={qcfFamily}
            fontSize={fontSize}
            lineHeight={lineHeight}
            ink={mushafStyle.ink}
            hl={hl}
            tajweed={tajweed}
            readerStyle="classic"
            readerBackground={mushafStyle.page}
            highlightStyle={highlightStyle}
            fadeMs={fadeMs}
            startingVerse={token.verseKey === startingVerseKey || token.verseKey === selectedKey}
            mark={colour ? markStyles[colour] : undefined}
            highlight={colour}
            preview={preview?.has(token.word.location) ?? false}
            verseKey={token.verseKey}
            onMarkerPress={onMarkerPress}
            onAyahPress={onAyahPress}
            medallionColor={medallionColor}
            active={!token.marker && activeWordKey === token.key}
            glowLit={!token.marker && (litKey === token.verseKey || activeWordKey === token.key)}
            live={!token.marker && nearRecited(token.verseKey, nearKey)}
          />
        );
      })}
    </View>
  );
});

const MushafWord = memo(function MushafWord({
  token,
  family,
  qcfFamily,
  fontSize,
  lineHeight,
  ink,
  hl,
  tajweed,
  readerStyle,
  readerBackground,
  highlightStyle,
  fadeMs,
  startingVerse,
  mark,
  highlight,
  preview,
  verseKey,
  onMarkerPress,
  onAyahPress,
  medallionColor,
  active,
  glowLit = false,
  live = false,
}: {
  token: MushafToken;
  family: string;
  qcfFamily: string | null;
  fontSize: number;
  lineHeight: number;
  ink: string;
  /** The page's follow-along colours; one object per page, so it never breaks the memo. */
  hl: Highlight;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  readerBackground: string;
  highlightStyle: HighlightStyle;
  fadeMs: number;
  startingVerse: boolean;
  mark?: ReturnType<typeof markStyle>['word'];
  highlight?: MarkColour;
  preview?: boolean;
  verseKey: string;
  onMarkerPress?: (verseKey: string) => void;
  /** With the tap's screen y, for chrome that opens beside the ayah (Free roam's Translation card). */
  onAyahPress?: (verseKey: string, pageY?: number) => void;
  medallionColor?: string;
  active: boolean;
  /** Glow mode: this word's letters are lit (its ayah is being recited). */
  glowLit?: boolean;
  /** Glow mode: its ayah is the recited one or a neighbour, so the glow fades rather than snaps. */
  live?: boolean;
}) {
  const measurable = useRef<Measurable>(null);
  useEffect(() => {
    if (active) measureAndReport(measurable);
  }, [active]);
  // The reader's own choice: while one ayah is recited, the surah's other ayahs fade back.
  const dimmed = useIsDimmed(verseKey, useReaderSettings((s) => s.dimWhilePlaying));

  const useQcf = Boolean(qcfFamily && token.codeV2);
  const segments = useMemo(
    () => (!useQcf && !token.marker && tajweed && scriptSupportsTajweed(family) && token.word.textTajweed
      ? parseTajweed(token.word.textTajweed)
      : null),
    [useQcf, family, tajweed, token],
  );
  const formattedText = useMemo(
    () => (useQcf ? token.codeV2! : segments ? null : formatScriptText(token.text, family, token.marker)),
    [useQcf, token.codeV2, token.text, token.marker, segments, family],
  );
  const formattedSegments = useMemo(
    () => (segments ? segments.map((s) => ({ rule: s.rule, text: formatScriptText(s.text, family, false) })) : null),
    [segments, family],
  );

  const handlePress = useCallback((event: { stopPropagation: () => void; nativeEvent?: { pageY?: number } }) => {
    event.stopPropagation();
    if (onAyahPress) {
      onAyahPress(verseKey, event.nativeEvent?.pageY);
      return;
    }
    // With a Meaning ribbon on screen a tap selects the ayah. Read at press time, so no word
    // subscribes to the switch.
    if (useAyahSelection.getState().tapSelects) {
      useAyahSelection.getState().toggle(verseKey);
      return;
    }
    if (token.marker) {
      onMarkerPress?.(verseKey);
      return;
    }
    markTipSeen('reader');
    openWord(token.word.location);
  }, [onAyahPress, onMarkerPress, token.marker, token.word.location, verseKey]);

  const handleLongPress = useCallback((event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    if (!token.marker) openAyah(token.verseKey);
  }, [token.marker, token.verseKey]);

  const surfaceBg = pageWordBackground(hl, highlightStyle, { highlight, preview, mark, active, startingVerse });
  const lit = active || glowLit;
  const { background: effectiveReaderBg, mix: segmentGlowMix } = tajweedGround(readerBackground, {
    fill: surfaceBg,
    lit,
    marked: Boolean(highlight),
    markMix: 0.32,
  });
  const segmentGlowTint = !lit && highlight ? GLOW_HEX[highlight] : hl.accent;
  // Ayah end markers always use UthmanicHafs when not in QCF mode so every script gets an ornate medallion.
  const resolvedFontFamily = useQcf ? qcfFamily! : (token.marker ? 'UthmanicHafs' : family);

  const inkPad = mushafInkPad(fontSize, useQcf ? QCF_INK_OVERHANG_EM[`${token.word.v2Page ?? ''}|${token.codeV2}`] : 0);
  const padY = mushafInkPadY(fontSize, useQcf ? 'qcf' : resolvedFontFamily);
  // The drawn box is larger than the layout slot on every side; the negative margins cancel it.
  const inkBox = {
    paddingHorizontal: inkPad,
    marginHorizontal: -inkPad,
    paddingTop: padY.top,
    paddingBottom: padY.bottom,
    marginTop: -padY.top,
    marginBottom: -padY.bottom,
  };
  const glowMode = highlightStyle === 'glow' && !token.marker;
  if (glowMode && (live || glowLit)) {
    // The halo needs room past the glyphs, more than the ink overhang alone.
    const pad = glowInkPad(hl.glow);
    inkBox.paddingHorizontal = Math.max(inkBox.paddingHorizontal, pad);
    inkBox.marginHorizontal = -inkBox.paddingHorizontal;
  }
  // Live words keep one surface type, so lighting and unlighting never remount the text mid-fade.
  const isLit = Boolean(active || startingVerse || highlight || mark || preview || (glowMode && live));
  const WordText = glowMode && live ? AnimatedGlowText : Text;
  const Surface = isLit ? WordSurface : View;

  return (
    <Pressable
      ref={measurable as never}
      testID={`mushaf-word-${token.key}`}
      accessibilityRole={token.marker ? undefined : 'button'}
      accessibilityLabel={token.marker ? `Ayah ${token.verseNumber}` : `${token.word.transliteration.text}: ${token.word.translation.text}`}
      onPress={handlePress}
      onLongPress={handleLongPress}
      style={dimmed ? (token.marker ? styles.tokenMarkerDim : styles.tokenDim) : token.marker ? styles.tokenMarker : styles.token}
    >
      <Surface
        testID={`mushaf-word-surface-${token.key}`}
        style={
          isLit
            ? [
                styles.tokenSurface,
                mark,
                {
                  backgroundColor: surfaceBg,
                  borderRadius: 8,
                  ...(Surface === Animated.View ? { transitionProperty: 'backgroundColor', transitionDuration: wordFadeMs(fadeMs) } : {}),
                },
              ]
            : styles.tokenSurfaceIdle
        }
      >
        <WordText
          accessibilityLanguage="ar"
          // Every line on a page uses the same measured page font size. Never ellipsize Quranic words.
          allowFontScaling={false}
          style={
            glowMode && (live || glowLit)
              ? [
                  styles.arabic,
                  { fontFamily: resolvedFontFamily, fontSize, lineHeight, ...inkBox },
                  glowTextStyle(hl.glow, { lit: glowLit, live, ink, fadeMs }),
                ]
              : [
                  styles.arabic,
                  {
                    fontFamily: resolvedFontFamily,
                    fontSize,
                    lineHeight,
                    ...inkBox,
                    color: token.marker ? (medallionColor ?? ink) : ink,
                  },
                ]
          }
        >
          {formattedSegments
            ? formattedSegments.map((segment, index) => {
                const ruleColor = segment.rule
                  ? tajweedColour(segment.rule, readerStyle, effectiveReaderBg, segmentGlowTint, segmentGlowMix)
                  : undefined;
                return (
                  <Text
                    key={`${index}-${segment.text}`}
                    accessibilityLanguage="ar"
                    style={ruleColor ? {
                      color: ruleColor,
                      ...((active || highlight) ? {
                        textShadowColor: withAlpha(segmentGlowTint, active ? 0.55 : 0.38),
                        textShadowRadius: active ? 8 : 5,
                        textShadowOffset: { width: 0, height: 0 },
                      } : {}),
                    } : undefined}
                  >
                    {segment.text}
                  </Text>
                );
              })
            : formattedText}
        </WordText>
      </Surface>
    </Pressable>
  );
});

/**
 * The exact string and font a token is drawn with. Layout widths MUST be looked up with this, not
 * the raw token text: ayah medallions are always drawn in UthmanicHafs (stripped of `۝`), and
 * IndoPak words are normalised by `nastaliqText` before drawing. Measuring anything else sizes the
 * slot for a different glyph run and the word clips or the line drifts out of the column.
 */
export function drawnToken(token: MushafToken, tajweed: boolean, family: string): { family: string; text: string } {
  const raw = !token.marker && tajweed && scriptSupportsTajweed(family) && token.word.textTajweed
    ? parseTajweed(token.word.textTajweed).map((segment) => segment.text).join('')
    : token.text;
  return {
    family: token.marker ? 'UthmanicHafs' : family,
    text: formatScriptText(raw, family, token.marker),
  };
}

function scriptSupportsTajweed(family: string) {
  return family === 'AmiriQuran' || family === 'ScheherazadeNew' || family === 'UthmanicHafs';
}

/**
 * The line under a page's frame: "Juz N · Hizb N" on the left, the page number in the middle and
 * a short hint on the right. Its height is part of the page's fixed chrome (`MUSHAF_CHROME`), so
 * it never takes room from the fifteen lines.
 */
export const MushafPageFooter = memo(function MushafPageFooter({
  pageNumber,
  juz,
  hizb,
  trailing = pageText.swipeToTurn,
  compact = false,
}: {
  pageNumber: number;
  juz?: number;
  hizb?: number;
  /** The right-hand text: "Swipe to turn" on a single page, the surah's name when two pages show. */
  trailing?: string;
  compact?: boolean;
}) {
  const style = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const side = [styles.footerSide, compact && styles.pageTextCompact, { color: style.muted }];
  return (
    <View testID={`mushaf-page-footer-${pageNumber}`} style={[styles.pageFooter, compact && styles.pageFooterCompact]}>
      <AccessibleText
        accessibilityLanguage="en"
        numberOfLines={1}
        maxFontSizeMultiplier={MUSHAF_CHROME_MAX_FONT_SCALE}
        style={side}
      >
        {juz && hizb ? pageText.juzHizb(juz, hizb) : ''}
      </AccessibleText>
      <AccessibleText
        accessibilityLanguage="en"
        accessibilityLabel={pageText.pageLabel(pageNumber)}
        numberOfLines={1}
        maxFontSizeMultiplier={MUSHAF_CHROME_MAX_FONT_SCALE}
        style={[styles.pageText, compact && styles.pageTextCompact, { color: style.ink }]}
      >
        {pageNumber}
      </AccessibleText>
      <AccessibleText
        accessibilityLanguage="en"
        numberOfLines={1}
        maxFontSizeMultiplier={MUSHAF_CHROME_MAX_FONT_SCALE}
        style={[side, styles.footerEnd]}
      >
        {trailing}
      </AccessibleText>
    </View>
  );
});

const styles = StyleSheet.create({
  line: {
    ...quranLtr,
    width: '100%',
    flexDirection: 'row-reverse',
    flexWrap: 'nowrap',
    alignItems: 'center',
    overflow: 'visible',
  },
  token: { flexShrink: 0 },
  tokenDim: { flexShrink: 0, opacity: 0.38 },
  // An ayah medallion's ink can overhang into the neighbouring word's box; paint it on top so a
  // later (left-hand) word's surface never covers its edge.
  tokenMarker: { flexShrink: 0, zIndex: 1 },
  tokenMarkerDim: { flexShrink: 0, zIndex: 1, opacity: 0.38 },
  tokenSurface: {},
  tokenSurfaceIdle: { backgroundColor: 'transparent', borderRadius: 8 },
  arabic: { textAlign: 'center', writingDirection: 'rtl', includeFontPadding: true },
  // English chrome reads left to right whatever the app's direction, like the board.
  pageFooter: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 },
  pageFooterCompact: { paddingTop: 4 },
  footerSide: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16, textAlign: 'left' },
  footerEnd: { textAlign: 'right' },
  pageText: { fontFamily: 'Inter-SemiBold', fontWeight: '700', fontSize: 12, lineHeight: 16 },
  pageTextCompact: { lineHeight: 14 },
});

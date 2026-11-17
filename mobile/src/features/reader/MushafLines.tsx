import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { PixelRatio, Pressable, StyleSheet, View, type TextStyle } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Animated from 'react-native-reanimated';
import { router } from 'expo-router';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { useJariya } from '../../theme/theme';
import { readingStyleColors, type TafsirReadingStyle } from '../../theme/readingStyles';
import { blend } from '../../theme/contrast';
import { arabicFace, wordText } from './script';
import { wordGeometry } from './geometry';
import { parseTajweed, tajweedColour } from './tajweed';
import { markStyle, verseHighlight, wordFadeMs } from './highlight';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';
import { measureAndReport, type Measurable } from './follow';
import { markTipSeen } from '../../state/tips';
import { useUserHighlights } from './userHighlights';

export interface MushafToken {
  key: string;
  word: Word;
  verseKey: string;
  verseNumber: number;
  marker: boolean;
  text: string;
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
        sequence,
      });
    };
    words.forEach((word, i) => add(word, false, verseIndex * 100000 + (word.position || i + 1)));
    if (ends.length) {
      const end = ends[0];
      add(end, true, verseIndex * 100000 + (end.position || words.length + 1));
    } else if (words.length) {
      const last = words[words.length - 1];
      const marker = { ...last, charType: 'end', textUthmani: '', textImlaei: '', textIndopak: '', location: `${verse.verseKey}:end` };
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
const CENTER_ALIGNED_LINES: Record<number, readonly number[]> = {
  255: [2],
  528: [9],
  534: [6],
  545: [6],
  586: [1],
  593: [2],
  594: [5],
  600: [10],
  602: [5, 15],
  603: [10, 15],
  604: [4, 9, 14, 15],
};

/** Uniformly fit all measured lines on a page; relax the minimum only to prevent overflow. */
export function fitMushafPage(containerWidth: number, lineWidths: readonly number[]) {
  const availableWidth = Math.max(0, containerWidth);
  const widestLine = Math.max(0, ...lineWidths);
  const naturalScale = widestLine > 0 ? availableWidth / widestLine : 1;
  const clampedScale = Math.min(1, Math.max(MUSHAF_MIN_FONT_RATIO, naturalScale));
  const scale = widestLine * clampedScale > availableWidth ? naturalScale : clampedScale;
  return { scale, width: Math.min(availableWidth, widestLine * scale), availableWidth, widestLine };
}

export function isMushafLineCentered(
  pageNumber: number,
  lineNumber: number,
) {
  return pageNumber === 1
    || pageNumber === 2
    || (CENTER_ALIGNED_LINES[pageNumber] ?? []).includes(lineNumber);
}

export function mushafLineAlignment(
  pageNumber: number,
  lineNumber: number,
): 'center' | 'space-between' {
  return isMushafLineCentered(pageNumber, lineNumber)
    ? 'center'
    : 'space-between';
}

interface PageMeasurements {
  fontKey: string;
  containerWidth: number;
}

interface MushafLayoutContextValue {
  fontKey: string;
  pageScale: (pageNumber: number) => number;
  pageMeasured: (pageNumber: number, containerWidth: number) => boolean;
  reportContainerWidth: (pageNumber: number, width: number, fontKey: string) => void;
}

const MushafLayoutContext = createContext<MushafLayoutContextValue | null>(null);

export function MushafPageLayoutProvider({
  fontScale,
  script,
  tajweed,
  items,
  children,
}: PropsWithChildren<{ fontScale: number; script: Script; tajweed: boolean; items: readonly MushafItem[] }>) {
  const baseFont = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false).arabicFont;
  const lineHeight = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false).arabicLine;
  const face = arabicFace(script);
  const fontKey = `${script}:${baseFont}`;
  const lines = useMemo(() => items.filter((item): item is MushafLineItem => item.type === 'line'), [items]);
  const linesByPage = useMemo(() => {
    const result: Record<number, MushafLineItem[]> = {};
    lines.forEach((line) => (result[line.pageNumber] ??= []).push(line));
    return result;
  }, [lines]);
  const [tokenWidths, setTokenWidths] = useState<Record<string, number>>({});
  const [measurements, setMeasurements] = useState<Record<number, PageMeasurements>>({});

  const reportTokenWidth = useCallback((tokenKey: string, measuredWidth: number, measuredFontKey: string) => {
    if (measuredWidth <= 0) return;
    const key = `${measuredFontKey}:${tokenKey}`;
    setTokenWidths((current) => current[key] === measuredWidth ? current : { ...current, [key]: measuredWidth });
  }, []);

  const reportContainerWidth = useCallback((pageNumber: number, containerWidth: number, measuredFontKey: string) => {
    if (containerWidth <= 0) return;
    setMeasurements((current) => {
      const page = current[pageNumber];
      if (page?.fontKey === measuredFontKey && page.containerWidth === containerWidth) return current;
      return {
        ...current,
        [pageNumber]: {
          fontKey: measuredFontKey,
          containerWidth,
        },
      };
    });
  }, []);

  const lineWidthsByPage = useMemo(() => {
    const result: Record<number, Record<string, number>> = {};
    lines.forEach((line) => {
      const widths = line.tokens.map((token) => tokenWidths[`${fontKey}:${token.key}`]);
      if (widths.some((width) => width === undefined)) return;
      (result[line.pageNumber] ??= {})[line.key] = widths.reduce((sum, width) => sum + (width ?? 0), 0);
    });
    return result;
  }, [fontKey, lines, tokenWidths]);

  const pageScale = useCallback((pageNumber: number) => {
    const page = measurements[pageNumber];
    const lineWidths = lineWidthsByPage[pageNumber] ?? {};
    if (
      !page
      || page.fontKey !== fontKey
      || Object.keys(lineWidths).length !== (linesByPage[pageNumber]?.length ?? 0)
    ) return 1;
    return fitMushafPage(page.containerWidth, Object.values(lineWidths)).scale;
  }, [fontKey, lineWidthsByPage, linesByPage, measurements]);

  const pageMeasured = useCallback((pageNumber: number, containerWidth: number) => {
    const page = measurements[pageNumber];
    return page?.fontKey === fontKey
      && page.containerWidth === containerWidth
      && Object.keys(lineWidthsByPage[pageNumber] ?? {}).length === (linesByPage[pageNumber]?.length ?? 0)
      && (linesByPage[pageNumber]?.length ?? 0) > 0;
  }, [fontKey, lineWidthsByPage, linesByPage, measurements]);
  const value = useMemo(
    () => ({ fontKey, pageScale, pageMeasured, reportContainerWidth }),
    [fontKey, pageScale, pageMeasured, reportContainerWidth],
  );
  return (
    <MushafLayoutContext.Provider value={value}>
      {children}
      <View
        pointerEvents="none"
        style={styles.measurement}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {lines.flatMap((line) => line.tokens.map((token) => (
          <Text
            key={`${fontKey}:${token.key}`}
            testID={`mushaf-measure-${token.key}`}
            allowFontScaling={false}
            numberOfLines={1}
            onLayout={(event) => reportTokenWidth(token.key, event.nativeEvent.layout.width, fontKey)}
            style={[styles.arabic, { fontFamily: face.family, fontSize: baseFont, lineHeight }]}
          >
            {measureTokenText(token, tajweed, face.family)}
          </Text>
        )))}
      </View>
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
}: MushafLineProps) {
  const j = useJariya();
  const colors = readingStyleColors(readerStyle, j);
  const glowColour = useReaderSettings((s) => s.glowColour);
  const hl = useMemo(() => verseHighlight(j, readerStyle, highlightStyle, glowColour), [j, readerStyle, highlightStyle, glowColour]);
  const face = arabicFace(script);
  const geometry = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false);
  const baseFont = geometry.arabicFont;
  const lineHeight = geometry.arabicLine;
  const layout = useContext(MushafLayoutContext);
  const fontKey = layout?.fontKey ?? `${script}:${baseFont}`;
  const pageScale = layout?.pageScale(item.pageNumber) ?? 1;
  const [width, setWidth] = useState(0);
  const measured = layout?.pageMeasured(item.pageNumber, width) ?? true;
  const alignment = mushafLineAlignment(item.pageNumber, item.lineNumber);
  const markedWordKey = useUserHighlights((s) =>
    s.words.filter((location) => item.tokens.some((token) => token.word.location === location)).join(','),
  );
  const markedWords = useMemo(() => new Set(markedWordKey ? markedWordKey.split(',') : []), [markedWordKey]);
  const markedAyahKey = useUserHighlights((s) =>
    s.ayahs.filter((key) => item.verseKeys.includes(key)).join(','),
  );
  const markedAyahs = useMemo(() => new Set(markedAyahKey ? markedAyahKey.split(',') : []), [markedAyahKey]);
  const mark = useMemo(() => markStyle(j, readerStyle, glowColour), [j, readerStyle, glowColour]);

  return (
    <View
      testID={item.key}
      onLayout={(event) => {
        const nextWidth = event.nativeEvent.layout.width;
        setWidth((current) => current === nextWidth ? current : nextWidth);
        layout?.reportContainerWidth(item.pageNumber, nextWidth, fontKey);
      }}
      style={[styles.line, {
        minHeight: lineHeight * pageScale + 8,
        justifyContent: alignment,
      }]}
    >
      {measured && item.tokens.map((token) => (
        <MushafWord
          key={token.key}
          token={token}
          family={face.family}
          fontSize={baseFont * pageScale}
          lineHeight={lineHeight * pageScale}
          ink={colors.text}
          accent={hl.accent}
          glow={hl.glow}
          box={hl.word}
          tajweed={tajweed}
          readerStyle={readerStyle}
          readerBackground={colors.background}
          highlightStyle={highlightStyle}
          fadeMs={fadeMs}
          startingVerseKey={startingVerseKey}
          mark={markedWords.has(token.word.location) || markedAyahs.has(token.verseKey) ? mark.word : undefined}
          startingBand={hl.band}
        />
      ))}
    </View>
  );
});

const MushafWord = memo(function MushafWord({
  token,
  family,
  fontSize,
  lineHeight,
  ink,
  accent,
  glow,
  box,
  tajweed,
  readerStyle,
  readerBackground,
  highlightStyle,
  fadeMs,
  startingVerseKey,
  mark,
  startingBand,
}: {
  token: MushafToken;
  family: string;
  fontSize: number;
  lineHeight: number;
  ink: string;
  accent: string;
  glow: ReturnType<typeof verseHighlight>['glow'];
  box: string;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  readerBackground: string;
  highlightStyle: HighlightStyle;
  fadeMs: number;
  startingVerseKey: string | null;
  mark?: ReturnType<typeof markStyle>['word'];
  startingBand: string;
}) {
  const active = usePlayer((s) => !token.marker && s.verseKey === token.verseKey && s.word === token.word.position);
  const startingVerse = token.verseKey === startingVerseKey;
  const measurable = useRef<Measurable>(null);
  useEffect(() => {
    if (active) measureAndReport(measurable);
  }, [active]);
  const segments = useMemo(
    () => (!token.marker && tajweed && scriptSupportsTajweed(family) && token.word.textTajweed ? parseTajweed(token.word.textTajweed) : null),
    [family, tajweed, token],
  );
  const onPress = () => {
    if (token.marker) return;
    markTipSeen('reader');
    router.push(`/reader/word?loc=${token.word.location}`);
  };
  const onLongPress = () => {
    if (!token.marker) router.push(`/reader/ayah?key=${token.verseKey}`);
  };

  return (
    <Pressable
      ref={measurable as never}
      testID={`mushaf-word-${token.key}`}
      accessibilityRole={token.marker ? undefined : 'button'}
      accessibilityLabel={token.marker ? `Ayah ${token.verseNumber}` : `${token.word.transliteration.text}: ${token.word.translation.text}`}
      onPress={(event) => { event.stopPropagation(); onPress(); }}
      onLongPress={(event) => { event.stopPropagation(); onLongPress(); }}
      style={styles.token}
    >
      <Animated.View testID={`mushaf-word-surface-${token.key}`} style={[styles.tokenSurface, mark, {
        backgroundColor: mark?.backgroundColor ?? (active && highlightStyle === 'box' ? box : startingVerse ? startingBand : 'transparent'),
        borderRadius: 8,
        transitionProperty: 'backgroundColor',
        transitionDuration: wordFadeMs(fadeMs),
      }]}>
        <Text
          accessibilityLanguage="ar"
          // Every line on a page uses the same measured page font size.
          allowFontScaling={false}
          numberOfLines={1}
          style={[
            styles.arabic,
            ({
              fontFamily: family,
              fontSize,
              lineHeight,
              color: active && highlightStyle === 'glow' ? accent : ink,
              transitionProperty: 'color, textShadowColor, textShadowRadius',
              transitionDuration: wordFadeMs(fadeMs),
            } as TextStyle & { transitionProperty: string }),
            active && highlightStyle === 'glow' ? glow : undefined,
          ]}
        >
          {segments
            ? segments.map((segment, index) => (
                <Text
                  key={`${index}-${segment.text}`}
                  accessibilityLanguage="ar"
                  style={segment.rule && !(active && highlightStyle === 'glow') ? {
                    color: tajweedColour(segment.rule, readerStyle, active ? blend(box, readerBackground) : readerBackground),
                  } : undefined}
                >
                  {segment.text}
                </Text>
              ))
            : token.text}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

function measureTokenText(token: MushafToken, tajweed: boolean, family: string) {
  if (!token.marker && tajweed && scriptSupportsTajweed(family) && token.word.textTajweed) {
    return parseTajweed(token.word.textTajweed).map((segment) => segment.text).join('');
  }
  return token.text;
}

function scriptSupportsTajweed(family: string) {
  return family === 'AmiriQuran' || family === 'ScheherazadeNew';
}

export const MushafPageFooter = memo(function MushafPageFooter({ pageNumber }: { pageNumber: number }) {
  const j = useJariya();
  return (
    <View testID={`mushaf-page-footer-${pageNumber}`} style={styles.pageFooter}>
      <Text accessibilityLanguage="ar" style={[styles.pageText, { color: j.muted }]}>{arabicIndic(pageNumber)}</Text>
      <View style={[styles.footerRule, { backgroundColor: j.glassEdge }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  line: {
    width: '100%',
    paddingVertical: 3,
    flexDirection: 'row-reverse',
    flexWrap: 'nowrap',
    alignItems: 'center',
    overflow: 'hidden',
  },
  token: { flexShrink: 0 },
  tokenSurface: {},
  measurement: { position: 'absolute', left: -10000, top: 0, opacity: 0 },
  arabic: { textAlign: 'center', writingDirection: 'rtl', includeFontPadding: true },
  pageFooter: { alignItems: 'center', gap: 6, paddingTop: 8, paddingBottom: 12 },
  footerRule: { alignSelf: 'stretch', height: StyleSheet.hairlineWidth },
  pageText: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 13 },
});

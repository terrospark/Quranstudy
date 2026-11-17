import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { verseHighlight, wordFadeMs } from './highlight';
import { useReaderSettings, type HighlightStyle, type Script } from './readerSettings';
import { measureAndReport, type Measurable } from './follow';
import { markTipSeen } from '../../state/tips';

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
  centered: boolean;
}

export interface MushafPageItem {
  type: 'page';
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
          centered: false,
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
  const finalVerseKey = verses.at(-1)?.verseKey;
  if (finalVerseKey) {
    const finalLine = lines.find((line) => line.verseKeys.includes(finalVerseKey));
    if (finalLine) finalLine.centered = true;
  }
  const result: MushafItem[] = [];
  let previousPage: number | null = null;
  for (const line of lines) {
    line.tokens.sort((a, b) => a.sequence - b.sequence);
    if (line.pageNumber !== previousPage) {
      if (previousPage !== null) result.push({ type: 'page', key: `page-${line.pageNumber}`, pageNumber: line.pageNumber });
      previousPage = line.pageNumber;
    }
    result.push(line);
  }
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

/** Fit measured token widths into a Mushaf row without a minimum scale that can reintroduce overflow. */
export function fitMushafLine(containerWidth: number, tokenWidths: readonly number[]) {
  const horizontalPadding = Math.min(12, Math.max(0, containerWidth / 2));
  const availableWidth = Math.max(0, containerWidth - horizontalPadding * 2);
  const measuredContentWidth = tokenWidths.reduce((sum, current) => sum + current, 0) + tokenWidths.length * 3;
  const scale = measuredContentWidth > availableWidth && measuredContentWidth > 0
    ? availableWidth / measuredContentWidth
    : 1;
  return {
    scale,
    width: horizontalPadding * 2 + Math.min(availableWidth, measuredContentWidth * scale),
    horizontalPadding,
  };
}

interface MushafLineProps {
  item: MushafLineItem;
  fontScale: number;
  script: Script;
  tajweed: boolean;
  readerStyle: TafsirReadingStyle;
  highlightStyle: HighlightStyle;
  fadeMs: number;
}

export const MushafLine = memo(function MushafLine({
  item,
  fontScale,
  script,
  tajweed,
  readerStyle,
  highlightStyle,
  fadeMs,
}: MushafLineProps) {
  const j = useJariya();
  const colors = readingStyleColors(readerStyle, j);
  const glowColour = useReaderSettings((s) => s.glowColour);
  const hl = useMemo(() => verseHighlight(j, readerStyle, highlightStyle, glowColour), [j, readerStyle, highlightStyle, glowColour]);
  const face = arabicFace(script);
  const geometry = wordGeometry(fontScale, PixelRatio.getFontScale(), script, false);
  const baseFont = geometry.arabicFont;
  const lineHeight = geometry.arabicLine;
  const [width, setWidth] = useState(0);
  const baseWidths = useMemo<Record<string, number>>(() => ({}), [item.key, baseFont]);
  const [fitState, setFitState] = useState({ key: item.key, font: baseFont, scale: 1 });
  const fit = fitState.key === item.key && fitState.font === baseFont ? fitState.scale : 1;
  const updateFit = useCallback((scale: number) => setFitState({ key: item.key, font: baseFont, scale }), [item.key, baseFont]);

  useEffect(() => {
    const measuredWidths = Object.values(baseWidths);
    if (width > 0 && measuredWidths.length === item.tokens.length) {
      updateFit(fitMushafLine(width, measuredWidths).scale);
    }
  }, [baseWidths, item.tokens.length, updateFit, width]);

  const reportWidth = useCallback((key: string, measured: number) => {
    if (measured <= 0 || baseWidths[key] !== undefined) return;
    baseWidths[key] = measured;
    const measuredWidths = Object.values(baseWidths);
    if (measuredWidths.length === item.tokens.length && width > 0) {
      updateFit(fitMushafLine(width, measuredWidths).scale);
    }
  }, [baseWidths, item.tokens.length, updateFit, width]);

  return (
    <View
      testID={item.key}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.line, { paddingHorizontal: width > 0 ? fitMushafLine(width, []).horizontalPadding : 12, minHeight: lineHeight * fit + 8, justifyContent: item.centered || item.tokens.filter((token) => !token.marker).length <= 3 ? 'center' : 'space-between' }]}
    >
      {item.tokens.map((token) => (
        <MushafWord
          key={token.key}
          token={token}
          family={face.family}
          fit={fit}
          fontSize={baseFont * fit}
          lineHeight={lineHeight * fit}
          ink={colors.text}
          accent={hl.accent}
          glow={hl.glow}
          box={hl.word}
          tajweed={tajweed}
          readerStyle={readerStyle}
          readerBackground={colors.background}
          highlightStyle={highlightStyle}
          fadeMs={fadeMs}
          onLayout={reportWidth}
        />
      ))}
    </View>
  );
});

const MushafWord = memo(function MushafWord({
  token,
  family,
  fit,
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
  onLayout,
}: {
  token: MushafToken;
  family: string;
  fit: number;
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
  onLayout: (key: string, width: number) => void;
}) {
  const active = usePlayer((s) => !token.marker && s.verseKey === token.verseKey && s.word === token.word.position);
  const measurable = useRef<Measurable>(null);
  useEffect(() => {
    if (active) measureAndReport(measurable);
  }, [active]);
  const segments = useMemo(
    () => (!token.marker && tajweed && scriptSupportsTajweed(family) && token.word.textTajweed ? parseTajweed(token.word.textTajweed) : null),
    [family, readerStyle, tajweed, token],
  );
  const onPress = () => {
    if (token.marker) return;
    markTipSeen('reader');
    if (token.word.audioUrl) void usePlayer.getState().playWord(token.word.audioUrl);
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
      onLayout={(event) => onLayout(token.key, event.nativeEvent.layout.width)}
      style={[styles.token, { paddingHorizontal: fit }]}
    >
      <Animated.View style={[styles.tokenSurface, { paddingHorizontal: 2 * fit, backgroundColor: active && highlightStyle === 'box' ? box : 'transparent', borderRadius: 8, transitionProperty: 'backgroundColor', transitionDuration: wordFadeMs(fadeMs) }]}>
        <Text
          accessibilityLanguage="ar"
          // Mushaf layout sizes Quran text to fit each line's fixed page width.
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.3}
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

function scriptSupportsTajweed(family: string) {
  return family === 'AmiriQuran' || family === 'ScheherazadeNew';
}

export const MushafPageSeparator = memo(function MushafPageSeparator({ pageNumber }: { pageNumber: number }) {
  const j = useJariya();
  return (
    <View testID={`mushaf-page-${pageNumber}`} style={styles.page}>
      <View style={[styles.rule, { backgroundColor: j.glassEdge }]} />
      <Text accessibilityLanguage="ar" style={[styles.pageText, { color: j.muted }]}>{arabicIndic(pageNumber)}</Text>
      <View style={[styles.rule, { backgroundColor: j.glassEdge }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  line: {
    width: '100%',
    paddingHorizontal: 12,
    paddingVertical: 3,
    flexDirection: 'row-reverse',
    flexWrap: 'nowrap',
    alignItems: 'center',
    overflow: 'visible',
  },
  token: { flexShrink: 0, paddingHorizontal: 1 },
  tokenSurface: { paddingHorizontal: 2 },
  arabic: { textAlign: 'center', writingDirection: 'rtl', includeFontPadding: true },
  page: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 24, paddingVertical: 8 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  pageText: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 13 },
});

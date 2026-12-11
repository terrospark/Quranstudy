import { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type LayoutChangeEvent } from 'react-native';
import { useVersesByPage } from '../../api/queries';
import { useComprehensionPage } from '../../api/teacher';
import { copy } from '../../copy';
import { blend, withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useContentDimensions } from '../../ui/primitives/contentWidth';
import { quranLtr } from '../../ui/quranDirection';
import { faintAlpha } from '../lessons/litPage';
import { fitQcfPageBox, MUSHAF_WORD_GAP_RATIO, mushafInkPad, mushafInkPadY } from '../reader/mushafLayout';
import { QCF_INK_OVERHANG_EM } from '../reader/qcfInkOverhang';
import { useHoldForQcfFont, useQcfPageFont } from '../reader/qcfFont';
import { buildComprehensionPage, type LensWord } from './comprehensionLens';

const MAX_FONT = 28;
const CARD_PAD = 16;
const FALLBACK_FACE = 'UthmanicHafs';

interface Props {
  learnerId: string | null;
  pageNumber: number;
  initialWidth?: number;
  onWordPress?: (word: LensWord) => void;
}

/**
 * Generalized 604-Page Fading Comprehension Lens card (ADR 0008).
 * Renders any Mushaf page (1..604) in KFGQPC QCF V2 with 4-level fading comprehension state.
 */
export const ComprehensionMushafCard = memo(function ComprehensionMushafCard({
  learnerId,
  pageNumber,
  initialWidth,
  onWordPress,
}: Props) {
  const j = useJariya();
  const screen = useContentDimensions();
  const verses = useVersesByPage(pageNumber);
  const locations = useMemo(() => {
    const out: string[] = [];
    for (const v of verses.data ?? []) {
      for (const w of v.words ?? []) {
        if (w.charType !== 'end') out.push(w.location || `${v.verseKey}:${w.position}`);
      }
    }
    return out;
  }, [verses.data]);

  const comp = useComprehensionPage(learnerId, pageNumber, locations, locations.length > 0);
  const family = useQcfPageFont(pageNumber, true);
  const holding = useHoldForQcfFont(pageNumber, true);
  const [measured, setMeasured] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const page = useMemo(
    () => (verses.data ? buildComprehensionPage(pageNumber, verses.data, comp.data?.words ?? []) : null),
    [pageNumber, verses.data, comp.data?.words],
  );

  const surface = useMemo(() => blend(j.card, j.bg), [j.card, j.bg]);
  const faint = useMemo(() => withAlpha(j.ink, faintAlpha(j.ink, surface)), [j.ink, surface]);
  const width = Math.max(1, measured ?? (initialWidth ?? screen.width - 40) - CARD_PAD * 2);
  const lineCount = page?.lines.length || 7;
  const fit = fitQcfPageBox({
    pageNumber,
    lines: Array.from({ length: lineCount }, (_, i) => ({
      key: String(i),
      words: 1,
      centered: pageNumber <= 2,
    })),
    availableWidth: width,
    maxFontSize: MAX_FONT,
  });

  const qcf = Boolean(family && page?.hasGlyphs);
  const ready = page !== null && page.lines.length > 0 && (qcf || !holding);
  const face = qcf ? family! : FALLBACK_FACE;
  const fontSize = qcf ? fit.fontSize : fit.fontSize * 0.9;
  const padY = mushafInkPadY(fontSize, qcf ? 'qcf' : FALLBACK_FACE);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setMeasured((prev) => (prev === w ? prev : w));
  }, []);

  const chosen = useMemo(() => {
    if (!picked || !page) return null;
    for (const l of page.lines) for (const w of l.words) if (w.key === picked) return w;
    return null;
  }, [picked, page]);

  const colorOf = (w: LensWord) => {
    if (w.marker) return j.goldText;
    if (w.fadingLevel === 3) return j.ink;
    if (w.fadingLevel === 2) return j.goldText;
    if (w.fadingLevel === 1) return j.accent;
    return faint;
  };

  return (
    <View
      style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}
      testID={`comprehension-page-${pageNumber}`}
    >
      <View style={styles.headerRow}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
          {copy.teacherComprehensionLens} · {pageNumber}
        </Text>
        {page && page.totalCount > 0 ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stat, { color: j.goldText }]}>
            {page.knownCount}/{page.totalCount}
          </Text>
        ) : null}
      </View>

      <View onLayout={onLayout} style={styles.block}>
        {ready
          ? page!.lines.map((line, i) => (
              <View
                key={line.key}
                style={[
                  styles.line,
                  {
                    height: fit.lineBox,
                    marginBottom: i < page!.lines.length - 1 ? fit.leading : 0,
                    columnGap: qcf ? 0 : fontSize * MUSHAF_WORD_GAP_RATIO,
                  },
                ]}
              >
                {line.words.map((w) => {
                  const glyph = qcf ? w.glyph! : w.text;
                  const padX = mushafInkPad(
                    fontSize,
                    qcf && w.glyph ? QCF_INK_OVERHANG_EM[`${pageNumber}|${w.glyph}`] ?? 0 : 0,
                  );
                  const selected = picked === w.key;
                  const inner = (
                    <RNText
                      allowFontScaling={false}
                      style={[
                        quranLtr,
                        {
                          fontFamily: face,
                          fontSize,
                          lineHeight: fit.lineBox,
                          color: colorOf(w),
                          paddingHorizontal: padX,
                          paddingTop: padY.top,
                          paddingBottom: padY.bottom,
                          textDecorationLine: w.fadingLevel === 1 ? 'underline' : 'none',
                        },
                      ]}
                    >
                      {glyph}
                    </RNText>
                  );
                  if (w.marker) return <View key={w.key}>{inner}</View>;
                  return (
                    <Pressable
                      key={w.key}
                      onPress={() => {
                        setPicked((prev) => (prev === w.key ? null : w.key));
                        onWordPress?.(w);
                      }}
                      style={[
                        styles.wordBtn,
                        selected && { backgroundColor: withAlpha(j.accent, 0.14), borderRadius: 6 },
                      ]}
                      accessibilityLabel={w.arabic}
                    >
                      {inner}
                    </Pressable>
                  );
                })}
              </View>
            ))
          : null}
      </View>

      {chosen ? (
        <View style={[styles.detail, { borderTopColor: j.outline }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detailArabic, { color: j.ink }]}>
            {chosen.arabic}
          </Text>
          {chosen.gloss ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detailGloss, { color: j.soft }]}>
              {chosen.gloss}
            </Text>
          ) : null}
          {chosen.clitics.length > 0 ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detailMeta, { color: j.accent }]}>
              {chosen.clitics.map((c) => c.arabic).join(' + ')}
              {chosen.lemma ? ` + ${chosen.lemma}` : ''}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: CARD_PAD, gap: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '600' },
  stat: { fontSize: 13, fontWeight: '700' },
  block: { width: '100%' },
  line: { flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center' },
  wordBtn: { minHeight: 44, justifyContent: 'center' },
  detail: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 4 },
  detailArabic: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 50, writingDirection: 'rtl', textAlign: 'right' },
  detailGloss: { fontSize: 14, lineHeight: 20 },
  detailMeta: { fontSize: 13, fontWeight: '600' },
});

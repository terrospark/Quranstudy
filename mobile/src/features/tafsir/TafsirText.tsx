import { memo, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent, type TextStyle } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { withAlpha } from '../../theme/contrast';
import { type as font } from '../../theme/type';
import type { TafsirReadingStyle } from '../../state/tafsirReading';
import { readingStyleColors } from '../../theme/readingStyles';
import { tafsirBlocks, type Block, type Run } from './tafsirBlocks';
import { splitGlossaryTerms, type GlossaryEntry } from './glossary';
import type { TafsirLanguage } from '../../api/tafsir';
import { quranLtr } from '../../ui/quranDirection';
import { tafsirText } from './tafsirText';

const QURAN = 'AmiriQuran';

interface Props {
  html: string;
  /** Body size: 18 in the sheet, smaller under an ayah. */
  size?: number;
  style?: TafsirReadingStyle;
  showArabic?: boolean;
  language?: TafsirLanguage;
  highlightedBlock?: number | null;
  blocks?: Block[];
  onBlockLayout?: (index: number, y: number) => void;
  onAreaLayout?: (y: number) => void;
  /** Line height as a multiple of the text size; the reading style's own when absent. */
  lineRatio?: number;
  /** Space between blocks; the reading style's own when absent. */
  blockGap?: number;
  /** Body face; the reading style's own when absent. */
  typeface?: 'sans' | 'serif';
  /** The passage chosen for copying or sharing. */
  selectedBlock?: number | null;
  /** When given, every passage is a button that reports its index. */
  onBlockPress?: (index: number) => void;
  /** When given, a tapped glossary term is reported here in place of the inline definition. */
  onTerm?: (entry: GlossaryEntry) => void;
  /** The glossary term whose meaning is showing. */
  activeTerm?: string | null;
}

interface ReadingPalette {
  background: string;
  text: string;
  heading: string;
  bodyFont: string;
  boldFont: string;
  lineHeight: number;
  paragraphGap: number;
  letterSpacing?: number;
  maxWidth?: number;
}

export const READING_STYLE_COPY: Record<TafsirReadingStyle, string> = {
  get classic() { return copy.tafsirClassicStyle; },
  get paper() { return copy.tafsirPaperStyle; },
  get easy() { return copy.tafsirEasyStyle; },
  get night() { return copy.tafsirNightStyle; },
  get highContrast() { return copy.tafsirHighContrastStyle; },
};

function stylePalette(style: TafsirReadingStyle, j: ReturnType<typeof useJariya>, size: number): ReadingPalette {
  const colors = readingStyleColors(style, j);
  switch (style) {
    case 'paper':
      return { ...colors, bodyFont: font.reading, boldFont: font.readingBold, lineHeight: Math.round(size * 1.6), paragraphGap: 12 };
    case 'easy': {
      const easySize = size;
      return {
        ...colors,
        bodyFont: font.ui,
        boldFont: font.uiMedium,
        lineHeight: Math.round(easySize * 1.75),
        paragraphGap: 22,
        letterSpacing: 0.2,
        maxWidth: 560,
      };
    }
    case 'night':
      return { ...colors, bodyFont: 'Inter-Regular', boldFont: 'Inter-SemiBold', lineHeight: Math.round(size * 1.65), paragraphGap: 12 };
    case 'highContrast':
      return { ...colors, bodyFont: font.uiMedium, boldFont: font.uiSemiBold, lineHeight: Math.round(size * 1.7), paragraphGap: 12 };
    default:
      return { ...colors, bodyFont: font.reading, boldFont: font.readingBold, lineHeight: Math.round(size * 1.55), paragraphGap: 12 };
  }
}

const runText = (runs: Run[]) => runs.map((run) => run.text).join('');
const arabicWordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** A tafsir passage rendered as native text, with Quran-font Arabic runs. */
export const TafsirText = memo(function TafsirText({
  html,
  size = 18,
  style = 'classic',
  showArabic = true,
  language = 'en',
  highlightedBlock = null,
  blocks: providedBlocks,
  onBlockLayout,
  onAreaLayout,
  lineRatio,
  blockGap,
  typeface,
  selectedBlock = null,
  onBlockPress,
  onTerm,
  activeTerm = null,
}: Props) {
  const j = useJariya();
  const [expandedArabic, setExpandedArabic] = useState<Set<string>>(() => new Set());
  const [selectedGlossary, setSelectedGlossary] = useState<{ entry: GlossaryEntry; blockIndex: number } | null>(null);
  const parsedBlocks = useMemo(() => tafsirBlocks(html), [html]);
  const blocks = providedBlocks ?? parsedBlocks;
  const hasReadingStyle = style !== undefined;
  const scaledSize = size * (style === 'easy' ? 1.08 : 1);
  const stylePal = stylePalette(style, j, scaledSize);
  const palette: ReadingPalette = {
    ...stylePal,
    ...(typeface === 'serif' ? { bodyFont: font.reading, boldFont: font.readingBold } : {}),
    ...(typeface === 'sans' ? { bodyFont: font.ui, boldFont: font.uiSemiBold } : {}),
    ...(lineRatio ? { lineHeight: Math.round(scaledSize * lineRatio) } : {}),
  };
  const accent = readingStyleColors(style, j).accent;
  const lineHeight = palette.lineHeight;
  // The surface the words sit on: Paper and High contrast are always light and Night always dark; the rest follow the app.
  const darkSurface = style === 'night' || (style !== 'paper' && style !== 'highContrast' && j.dark);

  const runStyle = (run: Run): TextStyle => {
    if (run.arabic) {
      const arabicFont = language === 'ar'
        ? run.quranQuote ? QURAN : 'NotoKufiArabic-Regular'
        : QURAN;
      return {
        fontFamily: arabicFont,
        ...(language !== 'ar' || run.quranQuote ? { fontSize: scaledSize * 1.25 } : {}),
        writingDirection: 'rtl',
      };
    }
    return {
      ...(run.bold ? { fontFamily: palette.boldFont } : {}),
      ...(run.italic ? { fontStyle: 'italic' as const } : {}),
      ...(run.sup ? { fontSize: scaledSize * 0.65, lineHeight } : {}),
      ...(style === 'highContrast' && run.link ? { textDecorationLine: 'underline' as const } : {}),
      ...(palette.letterSpacing ? { letterSpacing: palette.letterSpacing } : {}),
    };
  };

  const arabicChip = (id: string, text: string, inline: boolean) => {
    const expanded = expandedArabic.has(id);
    if (expanded) {
      return (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityLabel={copy.tafsirArabicCollapse}
          onPress={(event) => {
            event.stopPropagation();
            setExpandedArabic((current) => new Set([...current].filter((key) => key !== id)));
          }}
          style={inline ? styles.inlineArabic : styles.expandedArabic}
        >
          <Text accessibilityLanguage="ar" style={[styles.arabic, { color: palette.text, fontSize: scaledSize * 1.25, lineHeight: Math.round(scaledSize * 2.1) }]}>{text}</Text>
        </Pressable>
      );
    }
    return (
      <Pressable
        key={id}
        accessibilityRole="button"
        accessibilityLabel={copy.tafsirArabicExpand}
        onPress={(event) => {
          event.stopPropagation();
          setExpandedArabic((current) => new Set(current).add(id));
        }}
        style={[styles.arabicChip, { backgroundColor: darkSurface ? 'rgba(255,255,255,0.14)' : '#F2E8CE' }, inline && styles.inlineArabic]}
      >
          <Text style={[styles.chipText, { color: darkSurface ? '#F1E6C8' : palette.heading }]}>{copy.tafsirArabicChip}</Text>
      </Pressable>
    );
  };

  const textBlock = (block: Block, blockIndex: number) => {
    const heading = block.kind === 'h';
    const commentaryFont = language === 'ar'
      ? 'NotoKufiArabic-Regular'
      : heading ? palette.boldFont : palette.bodyFont;
    const base: TextStyle = {
      color: heading ? palette.heading : palette.text,
      fontFamily: commentaryFont,
      fontSize: heading ? scaledSize + 2 : scaledSize,
      lineHeight: block.rtl
          ? Math.round(scaledSize * 2.1)
          : heading ? Math.round((scaledSize + 2) * 1.4) : lineHeight,
      ...(palette.letterSpacing ? { letterSpacing: palette.letterSpacing } : {}),
      ...(block.rtl
        ? {
            fontFamily: language === 'ar' ? 'NotoKufiArabic-Regular' : QURAN,
            ...(language === 'en' ? { fontSize: scaledSize * 1.25 } : {}),
            textAlign: 'right',
            writingDirection: 'rtl',
          }
        : { textAlign: 'left', writingDirection: 'ltr' }),
    };

    const renderRuns = (runs: Run[]) => runs.flatMap((run, runIndex) => {
      const parts = language === 'en' && !run.arabic ? splitGlossaryTerms(run.text) : [{ text: run.text }];
      return parts.map((part, partIndex) => {
        const key = `${blockIndex}-${runIndex}-${partIndex}`;
        if (!part.entry) return <Text key={key} accessibilityLanguage={run.arabic ? 'ar' : undefined} style={runStyle(run)}>{part.text}</Text>;
        const entry = part.entry;
        return (
          <Text
            key={key}
            accessibilityLanguage={/[\u0600-\u06ff]/.test(part.text) ? 'ar' : undefined}
            accessibilityRole="button"
            accessibilityLabel={onTerm ? tafsirText.termLabel(entry.term) : `${entry.term}: ${entry.definition}`}
            onPress={(event) => {
              event.stopPropagation();
              if (onTerm) {
                onTerm(entry);
                return;
              }
              setSelectedGlossary((current) =>
                current !== null && current.entry === entry && current.blockIndex === blockIndex
                  ? null
                  : { entry, blockIndex },
              );
            }}
            style={[
              runStyle(run),
              styles.glossaryTerm,
              onTerm && { textDecorationColor: accent },
              onTerm && activeTerm === entry.term && { backgroundColor: withAlpha(accent, 0.16), color: accent },
            ]}
          >
            {part.text}
          </Text>
        );
      });
    });

    let content: ReactNode;
    if (!showArabic && block.rtl) {
      content = arabicChip(`block-${blockIndex}`, runText(block.runs), false);
    } else {

      const hasLongInlineArabic = !showArabic && block.runs.some((run) => run.arabic && arabicWordCount(run.text) > 3);
      let text: ReactNode;
      if (hasLongInlineArabic) {
        text = (
          <View style={styles.inlineRuns}>
            {block.runs.map((run, runIndex) =>
              run.arabic && arabicWordCount(run.text) > 3 ? (
                arabicChip(`block-${blockIndex}-run-${runIndex}`, run.text, true)
              ) : (
                <Text key={`block-${blockIndex}-run-${runIndex}`} accessibilityLanguage={run.arabic ? 'ar' : undefined} style={base}>
                  {renderRuns([run])}
                </Text>
              ),
            )}
          </View>
        );
      } else {
        text = (
          <Text testID={`tafsir-block-${blockIndex}`} accessibilityLanguage={block.rtl ? 'ar' : undefined} style={[base, block.kind === 'quote' && { color: palette.text }]}>
            {renderRuns(block.runs)}
          </Text>
        );
      }

      if (block.kind === 'li') {
        content = (
          <View style={styles.item}>
            <Text style={[base, styles.bullet, { color: j.goldText }]}>{block.bullet}</Text>
            <View style={styles.itemBody}>{text}</View>
          </View>
        );
      } else if (block.kind === 'quote') {
        content = (
          <View style={[styles.quote, { borderColor: j.gold, backgroundColor: withAlpha(j.gold, 0.06) }]}>
            {text}
          </View>
        );
      } else if (block.rtl && language === 'en') {
        content = (
          <View style={[styles.arabicCallout, { borderColor: j.gold, backgroundColor: withAlpha(j.gold, 0.055) }]}>
            {text}
          </View>
        );
      } else {
        content = text;
      }
    }
    // High contrast keeps the translucent wash it always had (on its white page).
    const isDarkSurface = darkSurface || style === 'highContrast';
    const wrapStyle = [
      styles.block,
      block.kind === 'p' && blockGap === undefined && { marginBottom: palette.paragraphGap - 12 },
      onBlockPress && styles.pressableBlock,
      highlightedBlock === blockIndex && [
        styles.highlighted,
        isDarkSurface && { backgroundColor: 'rgba(212, 160, 23, 0.22)' },
        onBlockPress && styles.highlightedInset,
      ],
      selectedBlock === blockIndex && { backgroundColor: withAlpha(accent, 0.15), borderColor: accent },
    ];
    const onWrapLayout = (event: LayoutChangeEvent) => onBlockLayout?.(blockIndex, event.nativeEvent.layout.y);
    if (onBlockPress) {
      return (
        <Pressable
          key={blockIndex}
          testID={`tafsir-block-wrap-${blockIndex}`}
          accessibilityRole="button"
          accessibilityState={{ selected: selectedBlock === blockIndex }}
          onPress={() => onBlockPress(blockIndex)}
          onLayout={onWrapLayout}
          style={wrapStyle}
        >
          {content}
        </Pressable>
      );
    }
    return (
      <View key={blockIndex} testID={`tafsir-block-wrap-${blockIndex}`} onLayout={onWrapLayout} style={wrapStyle}>
        {content}
        {selectedGlossary?.blockIndex === blockIndex && (
          <View style={[styles.glossaryPopover, { backgroundColor: palette.background, borderColor: j.gold }]}>
            <View style={styles.glossaryContent}>
              <Text accessibilityElementsHidden style={[styles.glossaryTermTitle, { color: j.goldText }]}>
                {selectedGlossary.entry.term.toUpperCase()}
              </Text>
              <Text style={[styles.glossaryDefinition, { color: palette.text }]}>
                {selectedGlossary.entry.definition}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.tafsirGlossaryDismiss}
              onPress={(event) => { event.stopPropagation(); setSelectedGlossary(null); }}
              style={styles.glossaryDismiss}
            >
              <Text style={[styles.glossaryDismissText, { color: palette.heading }]}>×</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  return (
    <View
      testID="tafsir-reading-area"
      onLayout={(event: LayoutChangeEvent) => onAreaLayout?.(event.nativeEvent.layout.y)}
      style={[
        styles.body,
        hasReadingStyle && { backgroundColor: palette.background },
        blockGap !== undefined && { gap: blockGap },
        palette.maxWidth ? { maxWidth: palette.maxWidth, alignSelf: 'center', width: '100%' } : null,
      ]}
    >
      {blocks.map(textBlock)}
    </View>
  );
});

const styles = StyleSheet.create({
  body: { gap: 12, padding: 0 },
  block: { borderRadius: 8 },
  item: { flexDirection: 'row', gap: 8 },
  bullet: { minWidth: 18 },
  itemBody: { flex: 1 },
  quote: { borderLeftWidth: 3, paddingLeft: 14, paddingVertical: 6, borderRadius: 8 },
  arabicCallout: {
    borderRightWidth: 3,
    paddingRight: 14,
    paddingLeft: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  pressableBlock: { paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1.5, borderColor: 'transparent' },
  highlightedInset: { paddingHorizontal: 8, paddingVertical: 6, marginHorizontal: 0 },
  highlighted: { backgroundColor: '#F4E4B8', paddingHorizontal: 8, paddingVertical: 4, marginHorizontal: -8 },
  arabic: { fontFamily: QURAN, textAlign: 'right', writingDirection: 'rtl', ...quranLtr },
  arabicChip: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 12, borderRadius: 22, backgroundColor: '#F2E8CE' },
  inlineArabic: { marginHorizontal: 2 },
  expandedArabic: { minHeight: 44, justifyContent: 'center', paddingVertical: 4 },
  chipText: { fontFamily: font.uiMedium, fontSize: 14 },
  inlineRuns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  glossaryTerm: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  glossaryPopover: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 8,
    marginTop: 6,
  },
  glossaryContent: { flex: 1, gap: 2 },
  glossaryTermTitle: { fontFamily: font.uiSemiBold, fontSize: 11, letterSpacing: 0.6 },
  glossaryDefinition: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  glossaryDismiss: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  glossaryDismissText: { fontFamily: font.uiMedium, fontSize: 22 },
});

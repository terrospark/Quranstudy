import { memo, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type TextStyle } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import type { TafsirReadingStyle } from '../../state/tafsirReading';
import { tafsirBlocks, type Block, type Run } from './tafsirBlocks';

const QURAN = 'AmiriQuran';

interface Props {
  html: string;
  /** Body size: 18 in the sheet, smaller under an ayah. */
  size?: number;
  style?: TafsirReadingStyle;
  showArabic?: boolean;
  highlightedBlock?: number | null;
  blocks?: Block[];
  onBlockLayout?: (index: number, y: number) => void;
  onAreaLayout?: (y: number) => void;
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
  classic: copy.tafsirClassicStyle,
  paper: copy.tafsirPaperStyle,
  easy: copy.tafsirEasyStyle,
  night: copy.tafsirNightStyle,
  highContrast: copy.tafsirHighContrastStyle,
};

function stylePalette(style: TafsirReadingStyle, j: ReturnType<typeof useJariya>, size: number): ReadingPalette {
  switch (style) {
    case 'paper':
      return { background: '#F4ECD8', text: '#3B2F22', heading: '#3B2F22', bodyFont: font.reading, boldFont: font.readingBold, lineHeight: Math.round(size * 1.6), paragraphGap: 12 };
    case 'easy': {
      const easySize = size;
      return {
        background: j.sheet,
        text: j.ink,
        heading: j.ink,
        bodyFont: font.ui,
        boldFont: font.uiMedium,
        lineHeight: Math.round(easySize * 1.75),
        paragraphGap: 22,
        letterSpacing: 0.2,
        maxWidth: 560,
      };
    }
    case 'night':
      return { background: '#15171A', text: '#D8D4CC', heading: '#D7B56D', bodyFont: 'Inter-Regular', boldFont: 'Inter-SemiBold', lineHeight: Math.round(size * 1.65), paragraphGap: 12 };
    case 'highContrast':
      return { background: '#FFFFFF', text: '#000000', heading: '#000000', bodyFont: font.uiMedium, boldFont: font.uiSemiBold, lineHeight: Math.round(size * 1.7), paragraphGap: 12 };
    default:
      return { background: j.sheet, text: j.ink, heading: j.ink, bodyFont: font.reading, boldFont: font.readingBold, lineHeight: Math.round(size * 1.55), paragraphGap: 12 };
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
  highlightedBlock = null,
  blocks: providedBlocks,
  onBlockLayout,
  onAreaLayout,
}: Props) {
  const j = useJariya();
  const [expandedArabic, setExpandedArabic] = useState<Set<string>>(() => new Set());
  const parsedBlocks = useMemo(() => tafsirBlocks(html), [html]);
  const blocks = providedBlocks ?? parsedBlocks;
  const hasReadingStyle = style !== undefined;
  const scaledSize = size * (style === 'easy' ? 1.08 : 1);
  const palette = stylePalette(style, j, scaledSize);
  const lineHeight = palette.lineHeight;

  const runStyle = (run: Run): TextStyle => {
    if (run.arabic) return { fontFamily: QURAN, fontSize: scaledSize * 1.25, writingDirection: 'rtl' };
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
          onPress={() => setExpandedArabic((current) => new Set([...current].filter((key) => key !== id)))}
          style={inline ? styles.inlineArabic : styles.expandedArabic}
        >
          <Text style={[styles.arabic, { color: palette.text, fontSize: scaledSize * 1.25, lineHeight: Math.round(scaledSize * 2.1) }]}>{text}</Text>
        </Pressable>
      );
    }
    return (
      <Pressable
        key={id}
        accessibilityRole="button"
        accessibilityLabel={copy.tafsirArabicExpand}
        onPress={() => setExpandedArabic((current) => new Set(current).add(id))}
        style={[styles.arabicChip, inline && styles.inlineArabic]}
      >
          <Text style={[styles.chipText, { color: palette.heading }]}>{copy.tafsirArabicChip}</Text>
      </Pressable>
    );
  };

  const textBlock = (block: Block, blockIndex: number) => {
    const heading = block.kind === 'h';
    const base: TextStyle = {
      color: heading ? palette.heading : palette.text,
      fontFamily: heading ? palette.boldFont : palette.bodyFont,
      fontSize: heading ? scaledSize + 2 : scaledSize,
      lineHeight: block.rtl ? Math.round(scaledSize * 2.1) : heading ? Math.round((scaledSize + 2) * 1.4) : lineHeight,
      ...(palette.letterSpacing ? { letterSpacing: palette.letterSpacing } : {}),
      ...(block.rtl
        ? { fontFamily: QURAN, fontSize: scaledSize * 1.25, textAlign: 'right', writingDirection: 'rtl' }
        : { textAlign: 'left', writingDirection: 'ltr' }),
    };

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
                <Text key={`block-${blockIndex}-run-${runIndex}`} style={base}>
                  <Text style={runStyle(run)}>{run.text}</Text>
                </Text>
              ),
            )}
          </View>
        );
      } else {
        text = (
          <Text testID={`tafsir-block-${blockIndex}`} style={[base, block.kind === 'quote' && { color: palette.text }]}>
            {block.runs.map((run, runIndex) => (
              <Text key={runIndex} style={runStyle(run)}>{run.text}</Text>
            ))}
          </Text>
        );
      }

      if (block.kind === 'li') {
        content = (
          <View style={styles.item}>
            <Text style={[base, styles.bullet]}>{block.bullet}</Text>
            <View style={styles.itemBody}>{text}</View>
          </View>
        );
      } else if (block.kind === 'quote') {
        content = <View style={[styles.quote, { borderColor: j.outline }]}>{text}</View>;
      } else {
        content = text;
      }
    }
    return (
      <View
        key={blockIndex}
        onLayout={(event: LayoutChangeEvent) => onBlockLayout?.(blockIndex, event.nativeEvent.layout.y)}
        style={[
          styles.block,
          block.kind === 'p' && { marginBottom: palette.paragraphGap - 12 },
          highlightedBlock === blockIndex && styles.highlighted,
        ]}
      >
        {content}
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
  quote: { borderLeftWidth: 2, paddingLeft: 12 },
  highlighted: { backgroundColor: '#F4E4B8', paddingHorizontal: 8, paddingVertical: 4, marginHorizontal: -8 },
  arabic: { fontFamily: QURAN, textAlign: 'right', writingDirection: 'rtl' },
  arabicChip: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 12, borderRadius: 22, backgroundColor: '#F2E8CE' },
  inlineArabic: { minHeight: 44, marginHorizontal: 2 },
  expandedArabic: { minHeight: 44, justifyContent: 'center', paddingVertical: 4 },
  chipText: { fontFamily: font.uiMedium, fontSize: 14 },
  inlineRuns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});

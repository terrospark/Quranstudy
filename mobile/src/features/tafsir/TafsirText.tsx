import { memo, useMemo } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { tafsirBlocks, type Block, type Run } from './tafsirBlocks';

const QURAN = 'AmiriQuran';

interface Props {
  html: string;
  /** Body size: 18 in the sheet, smaller under an ayah. */
  size?: number;
}

/** A tafsir passage as native text: paragraphs and headings in the reading serif, Arabic in the Quran font. */
export const TafsirText = memo(function TafsirText({ html, size = 18 }: Props) {
  const j = useJariya();
  const blocks = useMemo(() => tafsirBlocks(html), [html]);
  const lineHeight = Math.round(size * 1.6);

  const runStyle = (r: Run): TextStyle => {
    if (r.arabic) return { fontFamily: QURAN, fontSize: size * 1.25, writingDirection: 'rtl' };
    return {
      ...(r.bold ? { fontFamily: font.readingBold } : {}),
      ...(r.italic ? { fontStyle: 'italic' as const } : {}),
      ...(r.sup ? { fontSize: size * 0.65, lineHeight } : {}),
    };
  };

  const blockText = (b: Block, key: number) => {
    const heading = b.kind === 'h';
    const base: TextStyle = {
      color: j.ink,
      fontFamily: heading ? font.readingBold : font.reading,
      fontSize: heading ? size + 2 : size,
      lineHeight: b.rtl ? Math.round(size * 2.1) : heading ? Math.round((size + 2) * 1.4) : lineHeight,
      ...(b.rtl
        ? { fontFamily: QURAN, fontSize: size * 1.25, textAlign: 'right', writingDirection: 'rtl' }
        : { textAlign: 'left', writingDirection: 'ltr' }),
    };
    const text = (
      <Text style={[base, b.kind === 'quote' && { color: j.soft }]}>
        {b.runs.map((r, i) => (
          <Text key={i} style={runStyle(r)}>
            {r.text}
          </Text>
        ))}
      </Text>
    );
    if (b.kind === 'li') {
      return (
        <View key={key} style={styles.item}>
          <Text style={[base, styles.bullet]}>{b.bullet}</Text>
          <View style={styles.itemBody}>{text}</View>
        </View>
      );
    }
    if (b.kind === 'quote') {
      return (
        <View key={key} style={[styles.quote, { borderColor: j.outline }]}>
          {text}
        </View>
      );
    }
    return <View key={key}>{text}</View>;
  };

  return <View style={styles.body}>{blocks.map(blockText)}</View>;
});

const styles = StyleSheet.create({
  body: { gap: 12 },
  item: { flexDirection: 'row', gap: 8 },
  bullet: { minWidth: 18 },
  itemBody: { flex: 1 },
  quote: { borderLeftWidth: 2, paddingLeft: 12 },
});

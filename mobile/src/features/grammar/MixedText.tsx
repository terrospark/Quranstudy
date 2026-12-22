import type { ComponentProps } from 'react';
import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AR, NATURAL_LINE } from './arabicFace';

const ARABIC_RUN = /([؀-ۿݐ-ݿ]+(?:[ ][؀-ۿݐ-ݿ]+)*)/;
const ARABIC_TEST = /[؀-ۿݐ-ݿ]/;
/**
 * Left-to-right mark. Set on both sides of every Arabic run, so the English punctuation and spaces
 * between two runs ("takes ـتْ: شَرَحَتِ") stay left to right instead of joining the Arabic and
 * flipping the runs' order. An LRM is a plain strong character, understood on every platform.
 */
const LRM = '\u200E';
/** The lesson face runs smaller than a Latin one, so its words are set this much larger than the sentence. */
const INLINE_ARABIC_STEP = 3;
/** A paragraph with Arabic words inline is as tall as the lesson face's own line: any shorter and iOS cuts the marks. */
const INLINE_ARABIC_LINE = NATURAL_LINE.ScheherazadeNew;

/** The same text with an LRM either side of each Arabic run, for native (SwiftUI) text that draws a plain string. */
export const stripLrm = (text: string) => text.replace(/\u200E/g, '');

export const isolateArabic = (text: string) => {
  const clean = stripLrm(text);
  return ARABIC_TEST.test(clean) ? clean.replace(new RegExp(ARABIC_RUN.source, 'g'), `${LRM}$1${LRM}`) : clean;
};

type Props = Omit<ComponentProps<typeof Text>, 'style'> & { style?: StyleProp<TextStyle> };

/**
 * English copy with Arabic words inside it (an explanation, a prompt, a rule). The sentence reads
 * left to right even when it starts with Arabic, so its punctuation stays where it belongs, and
 * each Arabic run is set in the lesson face (never one that looks like the Mushaf), isolated by LRMs,
 * with room above and below for its marks.
 */
export function MixedText({ style, children, ...rest }: Props) {
  const flat = StyleSheet.flatten(style) ?? {};
  const text = typeof children === 'string' ? children : null;
  if (text === null || !ARABIC_TEST.test(text)) {
    return (
      <Text {...rest} style={[flat, styles.ltr]}>
        {children}
      </Text>
    );
  }
  const size = (typeof flat.fontSize === 'number' ? flat.fontSize : 17) + INLINE_ARABIC_STEP;
  const lineHeight = Math.max(typeof flat.lineHeight === 'number' ? flat.lineHeight : 0, Math.ceil(size * INLINE_ARABIC_LINE));
  const parts = text.split(ARABIC_RUN);
  const last = parts.length - 1;
  return (
    <Text {...rest} style={[styles.tall, flat, styles.ltr, { lineHeight }]}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <Text key={i} {...arabicA11y} style={[styles.arabic, { fontSize: size, lineHeight, color: flat.color }]}>
            {part}
          </Text>
        ) : (
          // The LRMs sit in the English pieces, either side of each run.
          `${i > 0 ? LRM : ''}${part}${i < last ? LRM : ''}`
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  ltr: { writingDirection: 'ltr' },
  arabic: { fontFamily: AR },
  // The tallest and lowest marks reach a little past the line, and iOS cuts them at the text's edge:
  // the padding gives them room and the negative margin keeps the layout where it was.
  tall: { paddingTop: 4, marginTop: -4, paddingBottom: 6, marginBottom: -6 },
});

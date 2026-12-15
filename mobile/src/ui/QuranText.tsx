import type { ComponentProps } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';
import { uthmanicHafsText } from '../features/reader/uthmanicHafsText';
import { AccessibleText } from './AccessibleText';

/** The face the Mushaf is printed in (KFGQPC Uthmanic Hafs), so Quran text looks the same everywhere. */
export const QURAN_FAMILY = 'UthmanicHafs';
/** Line height as a multiple of the font size: room for the stacked marks of one line under the tails of the last. */
const LINE_RATIO = 2;
/** Extra room above and below, so the tallest marks of the first line and the deepest tails of the last are not cut. */
const INK_PAD_EM = 0.17;

/** Uthmani text as the Mushaf face expects it (its own sukun and tanween code points). */
export const quranText = (text: string): string => uthmanicHafsText(text);

/** The font, line height and ink room for Quran text at `fontSize`. */
export function quranStyle(fontSize: number): TextStyle {
  const pad = Math.ceil(fontSize * INK_PAD_EM);
  return { fontFamily: QURAN_FAMILY, fontSize, lineHeight: Math.ceil(fontSize * LINE_RATIO), paddingTop: pad, paddingBottom: pad };
}

/**
 * Quran text (an ayah, a word, a root's letters) outside the reader, drawn as the Mushaf draws it.
 * Give the size in `style.fontSize`; the face, line height and ink room are set here.
 */
export function QuranText({ style, children, ...rest }: ComponentProps<typeof AccessibleText>) {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const size = flat.fontSize ?? 24;
  return (
    <AccessibleText accessibilityLanguage="ar" {...rest} style={[style, quranStyle(size)]}>
      {typeof children === 'string' ? quranText(children) : children}
    </AccessibleText>
  );
}

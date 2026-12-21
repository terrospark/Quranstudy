import type { TextStyle } from 'react-native';

/**
 * How a dhikr's words sit on the leaf. Apple's guidance: a paragraph of three or more lines reads
 * best aligned by its language, a short line centred. At the leaf's width and the default size,
 * three lines of Arabic are about 80 characters and three of the English about 110, so a text
 * part keeps its centring only up to these lengths (counting what is shown, notes included).
 */
export const SHORT_ARABIC = 90;
export const SHORT_MEANING = 140;
export const SHORT_TRANSLIT = 140;
/** A reference up to this long stays centred under the text. */
export const SHORT_SOURCE = 90;

export interface Shown {
  ar: string;
  /** The English meaning as shown; '' when it is hidden. */
  meaning: string;
  /** The transliteration as shown; '' when it is hidden. */
  translit: string;
}

/**
 * Whether a text part is short enough to centre. `scale` is the text size against the default (a
 * larger size wraps sooner, so the limits shrink with it). Only what is shown counts: in the
 * Arabic interface the meaning is hidden and cannot make the Arabic left-aligned.
 */
export function isShortPart(shown: Shown, scale = 1): boolean {
  const fits = (text: string, limit: number) => text.trim().length <= limit / scale;
  return fits(shown.ar, SHORT_ARABIC) && fits(shown.meaning, SHORT_MEANING) && fits(shown.translit, SHORT_TRANSLIT);
}

export function isShortSource(note: string, scale = 1): boolean {
  return note.trim().length <= SHORT_SOURCE / scale;
}

/**
 * Alignment for one kind of text. Short text is centred. Longer text is aligned by its language:
 * Arabic to the right edge, English and its transliteration to the left, whichever way the
 * interface reads.
 *
 * `screenRtl` is the direction of the screen the text sits in (the adhkar screen sets `direction`
 * from the interface language). On iOS React Native aligns `auto` by that direction and ignores
 * the text's own `writingDirection`, so long Arabic on an English screen sat on the left edge.
 * Text that reads the same way as the screen keeps `auto`. Text that reads the other way gets
 * `right`: the far edge of a left-to-right screen, and, because React Native swaps left and right
 * on a right-to-left screen, the left edge there. Either way it is where that text starts.
 */
export function alignFor(language: 'arabic' | 'latin', short: boolean, screenRtl: boolean): Pick<TextStyle, 'textAlign' | 'writingDirection'> {
  const textRtl = language === 'arabic';
  const writingDirection = textRtl ? 'rtl' : 'ltr';
  if (short) return { textAlign: 'center', writingDirection };
  return { textAlign: textRtl === screenRtl ? 'auto' : 'right', writingDirection };
}

/**
 * A meaning or transliteration may hold a bracketed aside on a second line ("…\n(note)"). The aside
 * is its own line, smaller and muted, still in its brackets.
 */
export function splitNote(text: string): { main: string; note: string | null } {
  const [first = '', ...rest] = text.trim().split('\n');
  const note = rest.map((l) => l.trim()).filter(Boolean).join(' ');
  return { main: first.trim(), note: note || null };
}

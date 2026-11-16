import { withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';
import { readingStyleColors, type TafsirReadingStyle } from '../../theme/readingStyles';

/**
 * Follow-along colours: a tinted pill behind the current word and a softer band
 * behind the current ayah. The Quran text itself keeps its ink colour.
 * `clear` is the accent at 0%, the resting state the highlights fade from and to.
 */
export function verseHighlight(t: Jariya, style: TafsirReadingStyle = 'classic'): { word: string; band: string; clear: string } {
  const accent = readingStyleColors(style, t).accent;
  return { word: withAlpha(accent, 0.26), band: withAlpha(accent, 0.09), clear: withAlpha(accent, 0) };
}

/**
 * How long the word pill fades. Recited words are short (a fifth of Alafasy's words in Al-Baqarah
 * last under 600 ms, some under 200 ms), so a 600 ms fade never reaches full tint before the next
 * word starts and the pill looks faint and late. The ayah band keeps the slower fade.
 * 0 (Reduce Motion) stays 0.
 */
export const WORD_FADE_MS = 120;
export function wordFadeMs(fadeMs: number): number {
  return Math.min(fadeMs, WORD_FADE_MS);
}

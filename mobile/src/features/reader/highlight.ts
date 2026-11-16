import { withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';
import { readingStyleColors, type TafsirReadingStyle } from '../../theme/readingStyles';
import type { HighlightStyle } from './readerSettings';

/**
 * Follow-along colours: a tinted pill behind the current word and a softer band
 * behind the current ayah. The Quran text itself keeps its ink colour.
 * `clear` is the accent at 0%, the resting state the highlights fade from and to.
 */
export function verseHighlight(
  t: Jariya,
  style: TafsirReadingStyle = 'classic',
  highlightStyle: HighlightStyle = 'box',
): { word: string; band: string; clear: string; accent: string; glow: { color: string; textShadowColor: string; textShadowRadius: number; textShadowOffset: { width: number; height: number } } } {
  const accent = readingStyleColors(style, t).accent;
  return {
    word: highlightStyle === 'box' ? withAlpha(accent, t.highContrast ? 0.38 : 0.26) : withAlpha(accent, 0),
    band: withAlpha(accent, highlightStyle === 'glow' ? (t.highContrast ? 0.08 : 0.045) : (t.highContrast ? 0.15 : 0.09)),
    clear: withAlpha(accent, 0),
    accent,
    glow: { color: accent, textShadowColor: withAlpha(accent, t.highContrast ? 0.82 : 0.6), textShadowRadius: t.highContrast ? 12 : 9, textShadowOffset: { width: 0, height: 0 } },
  };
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

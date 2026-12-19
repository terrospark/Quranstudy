import { blend, contrast, withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';
import { readingStyleColors, type TafsirReadingStyle } from '../../theme/readingStyles';
import type { GlowColour, HighlightStyle } from './readerSettings';

/** The glow choices other than the page accent. Each is nudged darker or lighter until it reads on the page. */
export const GLOW_HEX: Record<Exclude<GlowColour, 'accent'>, string> = {
  gold: '#D4A017',
  emerald: '#10A36B',
  sky: '#1E9BE0',
  rose: '#E0457B',
  violet: '#8B5CF6',
};

/** `colour`, moved towards black or white just enough to reach `min` contrast on `background`. */
export function readableOn(colour: string, background: string, min = 3): string {
  if (contrast(colour, background) >= min) return colour;
  const target = contrast('#000000', background) > contrast('#FFFFFF', background) ? '#000000' : '#FFFFFF';
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i += 1) {
    const mid = (low + high) / 2;
    if (contrast(blend(withAlpha(target, mid), colour), background) >= min) high = mid;
    else low = mid;
  }
  return blend(withAlpha(target, high), colour);
}

/** The glow colour for a page style: the page accent, or the chosen colour made readable on the page. */
export function glowColourFor(t: Jariya, style: TafsirReadingStyle, glowColour: GlowColour): string {
  const page = readingStyleColors(style, t);
  return glowColour === 'accent' ? page.accent : readableOn(GLOW_HEX[glowColour], page.background);
}

/**
 * Follow-along colours: a tinted pill behind the current word and a softer band
 * behind the current ayah. The Quran text itself keeps its ink colour.
 * `clear` is the accent at 0%, the resting state the highlights fade from and to.
 */
export function verseHighlight(
  t: Jariya,
  style: TafsirReadingStyle = 'classic',
  highlightStyle: HighlightStyle = 'box',
  glowColour: GlowColour = 'accent',
): { word: string; band: string; clear: string; accent: string; glow: { color: string; textShadowColor: string; textShadowRadius: number; textShadowOffset: { width: number; height: number } } } {
  const chosen = glowColourFor(t, style, glowColour);
  return {
    word: highlightStyle === 'box' ? withAlpha(chosen, t.highContrast ? 0.38 : 0.26) : withAlpha(chosen, 0),
    band: withAlpha(chosen, highlightStyle === 'glow' ? (t.highContrast ? 0.08 : 0.045) : (t.highContrast ? 0.15 : 0.09)),
    clear: withAlpha(chosen, 0),
    accent: chosen,
    glow: { color: chosen, textShadowColor: withAlpha(chosen, t.highContrast ? 0.95 : 0.8), textShadowRadius: t.highContrast ? 12 : 10, textShadowOffset: { width: 0, height: 0 } },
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

/**
 * The letter glow eases in and out while the recitation plays. It used to linger for 280 ms as an
 * after-image, but with words as short as 200 ms the glow trailed a word or two behind the voice;
 * now it is only a little slower than the pill. Reduce Motion (fadeMs 0) stays 0.
 */
export const GLOW_FADE_MS = 150;
export function glowFadeMs(fadeMs: number): number {
  return fadeMs === 0 ? 0 : GLOW_FADE_MS;
}

/** A marker colour name, the same set the glow offers. */
export type MarkColour = keyof typeof GLOW_HEX;

/**
 * A colour-marked ayah on the printed page: its letters lit in the mark colour with a halo, the way
 * the recited ayah glows, rather than a tinted box behind each word. The colour is nudged until it
 * reads on the page; `strength` is the recitation glow, so marks match its radius.
 */
export function markGlow(
  colour: MarkColour,
  page: string,
  strength: { textShadowRadius: number },
): { color: string; textShadowColor: string; textShadowRadius: number; textShadowOffset: { width: number; height: number } } {
  const color = readableOn(GLOW_HEX[colour], page);
  return {
    color,
    textShadowColor: withAlpha(color, 0.8),
    textShadowRadius: strength.textShadowRadius,
    textShadowOffset: { width: 0, height: 0 },
  };
}

/**
 * The look of a word or ayah the reader marked by hand: a translucent glass tint with a bright
 * hairline edge and a soft glow around it. Kept apart from the follow-along colours so both can
 * show at once.
 */
export function markStyle(t: Jariya, style: TafsirReadingStyle = 'classic', glowColour: GlowColour = 'accent') {
  const colour = glowColourFor(t, style, glowColour);
  return {
    word: {
      backgroundColor: withAlpha(colour, t.highContrast ? 0.24 : 0.14),
      boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: t.highContrast ? 12 : 10, color: withAlpha(colour, t.highContrast ? 0.7 : 0.45) }],
    },
    band: { backgroundColor: withAlpha(colour, t.highContrast ? 0.1 : 0.06), borderColor: withAlpha(colour, 0.3) },
  };
}

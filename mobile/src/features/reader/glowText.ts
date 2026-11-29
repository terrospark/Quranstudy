/**
 * How a word's letters glow while it is recited, shared by every reader view.
 *
 * Three things go wrong with a plain text shadow on iOS, and this file answers each:
 * - A text view draws only inside its own frame, and the frame hugs the glyphs, so the halo
 *   was cut off in straight lines. `glowInkPad` gives the text room on every side, cancelled by
 *   an equal negative margin so the word never moves.
 * - Reanimated transitions only run on Animated components, and only while the transition is
 *   still in the style. Words of the playing ayah ("live" words) therefore stay one Animated.Text
 *   for the whole ayah and keep the transition and a see-through halo at rest, so lighting and
 *   unlighting fade instead of snapping.
 * - Every other word stays a plain Text with no shadow, so a long page costs nothing extra.
 */
import { Platform, Text, type TextStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { withAlpha } from '../../theme/contrast';
import { glowFadeMs, type verseHighlight } from './highlight';

export type Glow = ReturnType<typeof verseHighlight>['glow'];

/** The text used for a word that may glow: Animated on iOS while its ayah is playing. */
export const AnimatedGlowText = Platform.OS === 'ios' ? Animated.Text : Text;

/** Room the halo needs past the glyphs: a blur spreads about one and a half times its radius. */
export function glowInkPad(glow: Glow): number {
  return Math.ceil(glow.textShadowRadius * 1.5);
}

/** Padding with the matching negative margin, so the halo has room and layout is unchanged. */
export function glowInkBox(pad: number): TextStyle {
  return { paddingHorizontal: pad, marginHorizontal: -pad };
}

/**
 * Colour and halo for one word. `lit` is the recited word; `live` is any word of the playing
 * ayah, which keeps the transition so its glow fades in and out.
 */
export function glowTextStyle(glow: Glow, opts: { lit: boolean; live: boolean; ink: string; fadeMs: number }): TextStyle {
  const { lit, live, ink, fadeMs } = opts;
  if (!live) return lit ? { ...glow } : { color: ink };
  return {
    color: lit ? glow.color : ink,
    textShadowColor: lit ? glow.textShadowColor : withAlpha(glow.color, 0),
    textShadowRadius: glow.textShadowRadius,
    textShadowOffset: glow.textShadowOffset,
    ...(Platform.OS === 'ios' && fadeMs > 0
      ? ({ transitionProperty: ['color', 'textShadowColor'], transitionDuration: glowFadeMs(fadeMs), transitionTimingFunction: 'ease-out' } as TextStyle)
      : {}),
  };
}

/**
 * Whether an ayah's words should be ready to fade: the recited ayah, the one before it (just
 * finished, still fading out) and the one after it (about to light, already mounted so it fades
 * in). Bounded to three ayahs, so a page of idle words stays plain text.
 */
export function nearRecited(verseKey: string, recited: string | null | undefined): boolean {
  if (!recited) return false;
  if (recited === verseKey) return true;
  const [s, a] = verseKey.split(':');
  const [rs, ra] = recited.split(':');
  return s === rs && Math.abs(Number(a) - Number(ra)) === 1;
}

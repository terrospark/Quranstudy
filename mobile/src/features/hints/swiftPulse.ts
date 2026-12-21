import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { useJariya } from '../../theme/theme';
import { Animation, animation, scaleEffect, strokeBorder, type BuiltInModifier } from '@expo/ui/swift-ui/modifiers';

/** One breath: 1 to 1.06 in this long, then back. */
export const BEAT_MS = 900;
const BREATH = 1.06;
const RING = 2;
const RING_CORNER = 14;

/**
 * Whether a SwiftUI control is in the "out" half of its breath. Flips every 900 ms while `on`,
 * and rests at false otherwise.
 *
 * Needed because @expo/ui cannot repeat an animation by itself: its chain is
 * `repeat: (params: { repeatCount: number; autoreverses?: boolean }) => ChainableAnimationType`
 * and the native side reads `@Field var repeatCount: Int?`, so there is no "forever", and an
 * `animation` modifier only runs when its `animatedValue` changes. So the caller drives the
 * change with this beat and the modifier animates between the two scale values.
 */
export function useBeat(on: boolean): boolean {
  const [beat, setBeat] = useState(false);
  useEffect(() => {
    if (!on) {
      // Back to rest, so the next time it turns on it starts from scale 1.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBeat(false);
      return;
    }
    const timer = setInterval(() => setBeat((b) => !b), BEAT_MS);
    return () => clearInterval(timer);
  }, [on]);
  return on && beat;
}

/**
 * Modifiers for a SwiftUI control whose hint is showing: an accent ring, and a breath between
 * scale 1 and 1.06 as `beat` flips (see `useBeat`). With Reduce Motion it is a still ring only.
 * Nothing when the hint is not showing. `accent` is the ring colour; pass the theme's accent.
 * `cornerRadius` (default 14) is the control's own, so the ring hugs a round button.
 */
export function swiftPulse(
  on: boolean,
  reduceMotion: boolean,
  beat = false,
  accent?: string,
  cornerRadius = RING_CORNER,
): BuiltInModifier[] {
  if (!on) return [];
  const ring = strokeBorder({ content: accent, style: { lineWidth: RING }, shape: 'roundedRectangle', cornerRadius });
  if (reduceMotion) return [ring];
  return [ring, scaleEffect(beat ? BREATH : 1), animation(Animation.easeInOut({ duration: BEAT_MS / 1000 }), beat)];
}

/**
 * `swiftPulse` for the component that owns the control: reads the theme's accent and Reduce
 * Motion, and runs the beat. Re-renders only its caller, every 900 ms, while `on`.
 */
export function useSwiftPulse(on: boolean, cornerRadius = RING_CORNER): BuiltInModifier[] {
  const accent = useJariya().accent;
  const reduceMotion = useReducedMotion();
  const beat = useBeat(on);
  return swiftPulse(on, reduceMotion, beat, accent, cornerRadius);
}

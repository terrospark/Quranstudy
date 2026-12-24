import { blend, contrast, withAlpha } from './contrast';
import type { Jariya } from './palettes';

/**
 * The gloss of a Today card, worked out from the theme like fired enamel: depth in the fill, light on
 * the polished rim, and the words on calm ground. Every fill is opaque and every text colour passes
 * 4.5:1 on all of it, whatever the family or accent; where a theme has no room, the wash gets weaker.
 */
export interface Enamel {
  /** The card's fill, top to foot. */
  fill: [string, string, string];
  /** The rim, lit corner to far corner. */
  rim: [string, string, string, string];
  rimWidth: number;
  shadow: { color: string; radius: number; y: number } | null;
}

const TEXT = ['ink', 'soft', 'muted', 'accent', 'goldText', 'tealInk', 'flameText', 'error'] as const;
const TEXT_MIN = 4.5;

/** The strongest opacity up to `max` at which every text colour still reads on the washed ground. */
function strongest(j: Jariya, wash: string, ground: string, max: number): number {
  for (let step = Math.round(max * 100); step > 0; step -= 1) {
    const washed = blend(withAlpha(wash, step / 100), ground);
    if (TEXT.every((role) => contrast(j[role], washed) >= TEXT_MIN)) return step / 100;
  }
  return 0;
}

/** Null under Increase Contrast and when decoration is off, where a card stays flat. */
export function enamel(j: Jariya, strength: number): Enamel | null {
  if (j.highContrast || strength <= 0) return null;
  const card = blend(j.card, j.bg);
  const edge = blend(j.cardBorder, card);
  const rimWidth = strength > 1 ? 2 : 1.5;
  const over = (color: string, alpha: number) => blend(withAlpha(color, alpha), card);

  if (j.dark) {
    // Light text loses contrast on a lighter ground, so the depth comes from a darker foot.
    return {
      fill: [over('#FFFFFF', strongest(j, '#FFFFFF', card, 0.07)), card, over('#000000', 0.22)],
      rim: [over('#FFFFFF', 0.5), over(j.gold, 0.55), edge, over(j.gold, 0.4)],
      rimWidth,
      shadow: null,
    };
  }

  // White on a white card cannot be seen, so the theme's metal tints the ground and white lies on it.
  const wash = strongest(j, j.gold, card, 0.2);
  return {
    fill: [card, card, over(j.gold, Math.min(wash, 0.14))],
    rim: [over(j.gold, 0.7), over(j.gold, 0.18), edge, over(j.gold, 0.5)],
    rimWidth,
    shadow: j.glassShadow && { color: j.glassShadow.color, radius: j.glassShadow.blur / 2, y: j.glassShadow.y },
  };
}

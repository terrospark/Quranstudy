import { blend, contrast, withAlpha } from './contrast';
import type { Jariya } from './palettes';

/** The polished edge of a glossy card: thin and crisp, a little wider in the Immersive look. */
export const rimWidthFor = (strength: number): number => (strength > 1 ? 1 : 0.75);

/**
 * The gloss of a card, worked out from the theme like fired enamel: depth in the fill, light on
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
  /** The Hisnul Muslim card's face: a deeper tint, engraved rays and a curved crystal over it. */
  dial: { tint: string; ray: string; rayOpacity: number; crystal: string; crystalOpacity: number };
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

/**
 * Null under Increase Contrast and when decoration is off, where a card stays flat.
 * `mild` is the whole app's finish: the same light at about half strength and no shadow. Today keeps the full one.
 */
export function enamel(j: Jariya, strength: number, mild = false): Enamel | null {
  if (j.highContrast || strength <= 0) return null;
  const card = blend(j.card, j.bg);
  const edge = blend(j.cardBorder, card);
  const rimWidth = rimWidthFor(strength);
  const k = mild ? 0.55 : 1;
  const over = (color: string, alpha: number) => blend(withAlpha(color, alpha), card);

  if (j.dark) {
    // Light text loses contrast on a lighter ground, so the depth comes from a darker foot.
    const deep = over('#000000', 0.3);
    const crystal = strongest(j, '#FFFFFF', deep, 0.12);
    const face = blend(withAlpha('#FFFFFF', crystal), deep);
    const ray = strongest(j, j.gold, face, 0.08);
    return {
      fill: [over('#FFFFFF', strongest(j, '#FFFFFF', card, 0.07 * k)), card, over('#000000', 0.22 * k)],
      rim: [over('#FFFFFF', 0.5 * k), over(j.gold, 0.55 * k), edge, over(j.gold, 0.4 * k)],
      rimWidth,
      shadow: null,
      dial: { tint: 'rgba(0,0,0,0.3)', ray: j.gold, rayOpacity: ray, crystal: '#FFFFFF', crystalOpacity: crystal },
    };
  }

  // White on a white card cannot be seen, so the theme's metal tints the ground and white lies on it.
  const wash = strongest(j, j.gold, card, 0.2);
  // The dial shares that room between its tint and its rays, because they lie on top of each other.
  const tint = Math.round(wash * 65) / 100;
  const ray = strongest(j, j.gold, over(j.gold, tint), 0.09);
  return {
    fill: [card, card, over(j.gold, Math.min(wash, 0.14 * k))],
    rim: [over(j.gold, 0.7 * k), over(j.gold, 0.18), edge, over(j.gold, 0.5 * k)],
    rimWidth,
    shadow: mild ? null : j.glassShadow && { color: j.glassShadow.color, radius: j.glassShadow.blur / 2, y: j.glassShadow.y },
    dial: { tint: withAlpha(j.gold, tint), ray: j.gold, rayOpacity: ray, crystal: '#FFFFFF', crystalOpacity: 0.7 },
  };
}

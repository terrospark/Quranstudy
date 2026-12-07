import { blend, contrast, withAlpha } from './contrast';
import type { Jariya } from './palettes';

/**
 * The curated accent colours. The brief rules out green and blue as accents, so every hue here
 * sits in the warm metals, reds and violets (accents.test.ts checks the hue of each).
 */
export const ACCENTS = [
  { id: 'champagne', hex: '#C9A96E' },
  { id: 'roseGold', hex: '#C98F84' },
  { id: 'copper', hex: '#B87333' },
  { id: 'amber', hex: '#D4952B' },
  { id: 'garnet', hex: '#A23B52' },
  { id: 'plum', hex: '#7E4C7C' },
  { id: 'lavender', hex: '#9C8AC9' },
  { id: 'silver', hex: '#A7A29C' },
] as const;

export type AccentId = (typeof ACCENTS)[number]['id'];

export const isAccentId = (value: unknown): value is AccentId => ACCENTS.some((a) => a.id === value);

export const accentHex = (id: AccentId | null | undefined): string | null => ACCENTS.find((a) => a.id === id)?.hex ?? null;

/** The colour moved towards `toward` in small steps until it reads at `min` on every background. */
export function readable(colour: string, toward: string, backgrounds: string[], min: number): string {
  for (let step = 0; step <= 20; step += 1) {
    const candidate = step === 0 ? colour : blend(withAlpha(toward, step / 20), colour);
    if (backgrounds.every((bg) => contrast(candidate, bg) >= min)) return candidate;
  }
  return toward;
}

/**
 * The amber of a word to say again. It is the same in every theme, because it means the same
 * thing in every theme (a gentle "once more", not a fault); on light cards it is deepened just
 * enough to read at 3:1, as a graphic must. Always shown with a dashed edge and a spoken label too.
 */
export const RETRY_AMBER = '#D4952B';

export function retryAmber(j: Pick<Jariya, 'dark' | 'bg' | 'card' | 'surface'>): string {
  return readable(RETRY_AMBER, j.dark ? '#FFFFFF' : '#000000', [j.card, j.bg, j.surface], 3);
}

/** Of white, the theme's ink and its background, the first that reads on `fill`. */
function inkOn(fill: string, j: Pick<Jariya, 'ink' | 'bg'>): string {
  const inks = ['#FFFFFF', j.ink, j.bg, '#000000'];
  return inks.find((c) => contrast(c, fill) >= 4.5) ?? inks.reduce((a, b) => (contrast(b, fill) > contrast(a, fill) ? b : a));
}

/**
 * The theme with the user's accent in place of its own: text and buttons take a version of it that
 * passes 4.5:1, graphics one that passes 3:1, and washes and tints the colour itself, faintly.
 */
export function withAccent(j: Jariya, hex: string): Jariya {
  const grounds = [j.bg, j.card, j.surface];
  const text = readable(hex, j.ink, grounds, 4.5);
  const graphic = readable(hex, j.ink, grounds, 3);
  const tintFill = blend(withAlpha(hex, 0.14), j.bg);
  const deep = readable(hex, j.dark ? '#000000' : j.ink, ['#FFFFFF'], 4.5);
  return {
    ...j,
    accent: text,
    buttonFill: text,
    buttonInk: inkOn(text, j),
    chipOn: text,
    tintFill,
    tintInk: contrast(text, tintFill) >= 4.5 ? text : j.ink,
    gold: hex,
    goldText: text,
    goldBadge: withAlpha(hex, 0.35),
    goldFaint: withAlpha(hex, 0.15),
    tabActive: withAlpha(hex, 0.18),
    // The capsule is now a faint wash of the accent, so its label is the page ink (the base ink belongs to the theme's own solid capsule).
    tabActiveInk: j.ink,
    teal: graphic,
    tealGraphic: graphic,
    tealInk: text,
    tealOutline: withAlpha(hex, 0.4),
    flame: graphic,
    flameText: text,
    washes: { ...j.washes, progress: [deep, blend(withAlpha('#000000', 0.18), deep)] },
  };
}

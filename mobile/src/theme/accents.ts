import { blend, contrast, withAlpha } from './contrast';
import type { Jariya } from './palettes';

/** The accents offered before any colour could be picked. Kept so a saved one still opens as its colour. */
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

import type { MushafStyleId } from '../mushafStyles';

/** The colours of Freeroam's header and bar for one Mushaf style: the glass stain and what sits on it. */
export interface ChromePalette {
  /** The colour the glass (or, without glass, the solid strip) is stained with. */
  strip: string;
  /** Icons and labels. */
  ink: string;
  /** Secondary labels: the page number, the pace, idle captions. */
  inkSoft: string;
  /** The soft wash behind an active button. */
  active: string;
  /** Which system scheme the glass renders its own controls in, so they match the ink. */
  scheme: 'light' | 'dark';
}

const WHITE_ON = (strip: string): ChromePalette => ({ strip, ink: '#FFFFFF', inkSoft: '#FFFFFFB3', active: '#FFFFFF38', scheme: 'dark' });
const DARK_ON = (strip: string): ChromePalette => ({ strip, ink: '#1A140E', inkSoft: '#1A140EB3', active: '#1A140E24', scheme: 'light' });

/** Soft gold for Warm Parchment and Madinah Night; it is light, so it carries dark ink. */
export const SOFT_GOLD = '#D7B56D';

const PALETTES: Record<MushafStyleId, ChromePalette> = {
  green: WHITE_ON('#0B7A5B'),
  // A shade deeper than the page's rose (#D93D75) so white captions clear 4.5:1.
  cyan: WHITE_ON('#D1386F'),
  warm: DARK_ON(SOFT_GOLD),
  night: DARK_ON(SOFT_GOLD),
};

/** The header and bar colours for a Mushaf style, so the chrome changes with the style. */
export function chromePalette(style: { id: MushafStyleId }): ChromePalette {
  return PALETTES[style.id] ?? PALETTES.green;
}

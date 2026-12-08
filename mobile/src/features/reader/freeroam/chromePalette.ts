import { contrast, withAlpha } from '../../../theme/contrast';
import { useJariya } from '../../../theme/theme';

/** The colours of the scrolling Mushaf's header, pills and cards: the glass stain and what sits on it. */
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

/**
 * The reader's controls take the app's look from Customise, on every Mushaf style: the strip is
 * the app's button colour and the ink its button ink, which the themes keep readable (4.5:1).
 * The Mushaf style colours only the page itself (paper, ink, banners and ayah markers).
 */
export function chromePalette(app: { buttonFill: string; buttonInk: string }): ChromePalette {
  const lightInk = contrast(app.buttonInk, '#000000') > contrast(app.buttonInk, '#FFFFFF');
  return {
    strip: app.buttonFill,
    ink: app.buttonInk,
    inkSoft: withAlpha(app.buttonInk, 0.72),
    active: withAlpha(app.buttonInk, lightInk ? 0.22 : 0.14),
    scheme: lightInk ? 'dark' : 'light',
  };
}

/** The chrome palette for the app's current look (follows the Customise preview too). */
export function useChromePalette(): ChromePalette {
  return chromePalette(useJariya());
}

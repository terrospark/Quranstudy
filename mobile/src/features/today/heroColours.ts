import { contrast } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';

/** The colours of the portion hero, worked out from the theme so each family keeps readable text. */
export interface HeroColours {
  /** The gradient behind the hero, top-left to bottom-right; the same colour twice under Increase Contrast. */
  stops: [string, string];
  /** The flat colour of the hero card, as the prototype draws it: the lighter end of the wash. */
  fill: string;
  /** Every line of text on the hero. */
  ink: string;
  /** The small "Done today" pill. */
  pillFill: string;
  pillInk: string;
  buttonFill: string;
  buttonInk: string;
}

const TEXT_MIN = 4.5;
const SHAPE_MIN = 3;

/**
 * Text on the hero is white on Lapis; a family whose progress wash is light (Night & Gold, dark)
 * takes its own ink instead, so the text passes 4.5:1 on both ends of the gradient everywhere.
 */
export function heroColours(j: Pick<Jariya, 'washes' | 'dark' | 'highContrast' | 'ink' | 'bg' | 'card' | 'goldFaint' | 'goldText' | 'tealInk'>): HeroColours {
  const [first, second = first] = j.washes.progress;
  const stops: [string, string] = j.highContrast ? [first, first] : [first, second];
  const worst = (colour: string) => Math.min(contrast(colour, stops[0]), contrast(colour, stops[1]));

  const inks = [j.dark ? '#F1F2F8' : '#FFFFFF', j.ink, j.bg, '#FFFFFF', '#000000'];
  const ink = inks.find((c) => worst(c) >= TEXT_MIN) ?? inks.reduce((a, b) => (worst(b) > worst(a) ? b : a));

  const fill = stops[1];
  const pills: [string, string][] = [
    [j.goldFaint, j.tealInk],
    [j.goldFaint, j.goldText],
    [ink, fill],
  ];
  const [pillFill, pillInk] = pills.find(([f, t]) => contrast(t, f) >= TEXT_MIN) ?? pills[pills.length - 1];

  const buttons: [string, string][] = [
    [j.card, j.tealInk],
    [j.goldFaint, j.goldText],
    [j.card, j.ink],
    [ink, stops[0]],
  ];
  const [buttonFill, buttonInk] =
    buttons.find(([fill, text]) => contrast(text, fill) >= TEXT_MIN && worst(fill) >= SHAPE_MIN) ?? buttons[buttons.length - 1];
  return { stops, fill, ink, pillFill, pillInk, buttonFill, buttonInk };
}

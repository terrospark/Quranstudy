import { contrast } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';

/** The colours of the portion hero, worked out from the theme so each family keeps readable text. */
export interface HeroColours {
  /** The flat colour of the hero card. */
  fill: string;
  /** Every line of text on the hero. */
  ink: string;
  /** The small "Done today" pill. */
  pillFill: string;
  pillInk: string;
  buttonFill: string;
  buttonInk: string;
}

const SHAPE_MIN = 3;

/** White on most themes; a pale hero takes a dark ink instead, so the text always passes 4.5:1, or 7:1 under Increase Contrast. */
export function heroColours(
  j: Pick<Jariya, 'washes' | 'highContrast' | 'dark' | 'ink' | 'bg' | 'card' | 'goldFaint' | 'goldText' | 'accent' | 'buttonFill' | 'buttonInk'>,
): HeroColours {
  const TEXT_MIN = j.highContrast ? 7 : 4.5;
  const fill = j.washes.progress[1];
  const on = (colour: string) => contrast(colour, fill);

  const inks = [j.dark ? '#F1F2F8' : '#FFFFFF', j.ink, j.bg, '#FFFFFF', '#000000'];
  const ink = inks.find((c) => on(c) >= TEXT_MIN) ?? inks.reduce((a, b) => (on(b) > on(a) ? b : a));

  const pills: [string, string][] = [
    [j.goldFaint, j.goldText],
    [ink, fill],
  ];
  const [pillFill, pillInk] = pills.find(([f, t]) => contrast(t, f) >= TEXT_MIN) ?? pills[pills.length - 1]!;

  const buttons: [string, string][] = [
    [j.card, j.accent],
    [j.buttonFill, j.buttonInk],
    [j.card, j.ink],
    [ink, fill],
  ];
  const [buttonFill, buttonInk] =
    buttons.find(([f, t]) => contrast(t, f) >= TEXT_MIN && on(f) >= SHAPE_MIN) ?? buttons[buttons.length - 1]!;
  return { fill, ink, pillFill, pillInk, buttonFill, buttonInk };
}

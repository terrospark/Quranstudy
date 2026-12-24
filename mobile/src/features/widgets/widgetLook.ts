import { blend } from '../../theme/contrast';
import { enamel } from '../../theme/enamel';
import type { Jariya } from '../../theme/palettes';

/** A widget's colours for one appearance, all opaque hex, so native code draws them as they are. */
export interface WidgetColours {
  fill: string[];
  rim: string[];
  rimWidth: number;
  label: string;
  title: string;
  detail: string;
  /** Filled beads and the read part of the bar. */
  on: string;
  /** Empty beads and the rest of the bar. */
  off: string;
}

/** The Today card's gloss in the theme the Learner chose; flat where the card is flat. */
export function widgetColours(j: Jariya, strength: number): WidgetColours {
  const card = blend(j.card, j.bg);
  const gloss = enamel(j, strength);
  const edge = blend(j.cardBorder, card);
  const solid = (colour: string) => blend(colour, card);
  return {
    fill: gloss?.fill ?? [card, card, card],
    rim: gloss?.rim ?? [edge, edge, edge, edge],
    rimWidth: gloss?.rimWidth ?? 1,
    label: solid(j.muted),
    title: solid(j.ink),
    detail: solid(j.goldText),
    on: solid(j.goldText),
    off: solid(j.track),
  };
}

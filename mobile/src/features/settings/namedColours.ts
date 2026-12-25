import { copy } from '../../copy';
import { hexToHsb } from '../prayer/colours';

/** Ready-picked colours for the whole app, in the order of a colour wheel. Labels follow the app language. */
export const NAMED_COLOURS: readonly { id: string; hex: string; label: string }[] = [
  { id: 'red', hex: '#C62828', get label() { return copy.colourRed; } },
  { id: 'orange', hex: '#D9661F', get label() { return copy.colourOrange; } },
  { id: 'amber', hex: '#D4952B', get label() { return copy.colourAmber; } },
  { id: 'yellow', hex: '#F2C200', get label() { return copy.colourYellow; } },
  { id: 'green', hex: '#2E7D4F', get label() { return copy.colourGreen; } },
  { id: 'teal', hex: '#12807A', get label() { return copy.colourTeal; } },
  { id: 'sky', hex: '#2E86C1', get label() { return copy.colourSky; } },
  { id: 'blue', hex: '#2F55C8', get label() { return copy.colourBlue; } },
  { id: 'violet', hex: '#6A4BC0', get label() { return copy.colourViolet; } },
  { id: 'plum', hex: '#7E4C7C', get label() { return copy.colourPlum; } },
  { id: 'rose', hex: '#C2557A', get label() { return copy.colourRose; } },
  { id: 'stone', hex: '#7A746B', get label() { return copy.colourStone; } },
];

/** The named colour nearest to a hue in degrees, so a screen reader can say more than a number. */
export function hueName(hue: number): string {
  const away = (hex: string) => {
    const gap = Math.abs(hexToHsb(hex).h - hue) % 360;
    return Math.min(gap, 360 - gap);
  };
  const named = NAMED_COLOURS.filter((c) => c.id !== 'stone');
  return named.reduce((best, c) => (away(c.hex) < away(best.hex) ? c : best)).label;
}

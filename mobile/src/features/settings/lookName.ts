import { RECIPES, type Trim } from '../../theme/dye';
import type { Look } from '../../theme/settings';
import { NAMED_COLOURS } from './namedColours';
import { FAMILIES } from './options';

/** What to call a look in one word: its named colour, the colour's code, or its ready-made theme. */
export const lookName = ({ family, colour }: Pick<Look, 'family' | 'colour'>): string =>
  colour ? (NAMED_COLOURS.find((c) => c.hex === colour)?.label ?? colour) : (FAMILIES.find((f) => f.value === family)?.label ?? '');

/** The ornament a look shows: the one picked, or else gold for a picked colour and the theme's own for a theme. */
export const trimOf = ({ family, colour, trim }: Pick<Look, 'family' | 'colour' | 'trim'>): Trim =>
  trim ?? (colour ? 'gold' : RECIPES[family].trim);

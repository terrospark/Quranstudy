import type { ReactNode } from 'react';
import { blend, withAlpha } from '../../../theme/contrast';
import type { Jariya } from '../../../theme/palettes';

/** The colours a drawing may use. The gold, the teal and the lines come from the theme, so a picture reads in light and dark. */
export interface Inks {
  line: string;
  gold: string;
  teal: string;
  /** Pale grounds under the lines. Opaque, because one thing may stand in front of another. */
  goldWash: string;
  tealWash: string;
  paper: string;
  skin: string;
  leaf: string;
  /** Hair, open doorways, the cloth of the Kaaba: dark in both themes. */
  dark: string;
}

/** Drawn on a square of 100 by 100. */
export type Drawing = (c: Inks) => ReactNode;

export function inksOf(j: Jariya): Inks {
  const paper = blend(j.card, j.bg);
  return {
    line: j.ink,
    gold: j.gold,
    teal: j.teal,
    goldWash: blend(withAlpha(j.gold, 0.26), paper),
    tealWash: blend(withAlpha(j.teal, 0.22), paper),
    paper,
    skin: j.dark ? '#B07B58' : '#8C5A3B',
    leaf: j.dark ? '#5E9E6E' : '#3C7A4E',
    dark: j.dark ? '#04060E' : j.ink,
  };
}

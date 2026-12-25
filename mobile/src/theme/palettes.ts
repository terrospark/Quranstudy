import { dye, RECIPES, type Trim } from './dye';

export type Family =
  | 'lapis'
  | 'pearl'
  | 'aurora'
  | 'solarEclipse'
  | 'noor'
  | 'nightGold'
  | 'paper';
export type Appearance = 'system' | 'light' | 'dark';
export type DayBand = 'afterFajr' | 'midday' | 'maghrib' | 'night';

export interface GlassShadow {
  color: string;
  blur: number;
  y: number;
}

export interface Jariya {
  family: Family;
  dark: boolean;
  highContrast: boolean;
  bg: string;
  ink: string;
  soft: string;
  muted: string;
  accent: string;
  buttonFill: string;
  buttonInk: string;
  /** Fill of a secondary (tinted) button: the accent washed over the background. Opaque. */
  tintFill: string;
  /** Text on tintFill: the accent where it is readable there, else ink. */
  tintInk: string;
  ringTrack: string;
  outline: string;
  glassTop: string;
  glassBottom: string;
  glassEdge: string;
  glassHighlight: string;
  glassShadow: GlassShadow | null;
  surface: string;
  stream2: string;
  stream3: string;
  error: string;
  /** A right answer, and what is written on it. The same green in every theme, because it means the same thing. */
  right: string;
  rightInk: string;
  sky: Record<DayBand, string>;
  card: string;
  cardBorder: string;
  sheet: string;
  gold: string;
  goldText: string;
  goldBadge: string;
  goldFaint: string;
  track: string;
  tabActive: string;
  /** Icon and label on the active tab capsule. */
  tabActiveInk: string;
  chipOn: string;
  teal: string;
  tealGraphic: string;
  tealInk: string;
  tealDeep: string;
  tealOutline: string;
  flame: string;
  flameText: string;
  washes: Washes;
  /** The signs drawn on a taught word. The same in every theme and accent, so each keeps its own colour. */
  signs: SignInks;
}

/** A mark's colour and the bead behind it. */
export interface SignInk {
  mark: string;
  seat: string;
}

/** Gold for the ending -u, teal for -i and the bar under al-, rose for -a and the feminine ending. */
export interface SignInks {
  gold: SignInk;
  teal: SignInk;
  rose: SignInk;
}

const SIGNS: Record<'light' | 'dark', SignInks> = {
  light: { gold: { mark: '#7A5610', seat: '#F7E2AE' }, teal: { mark: '#23389A', seat: '#D3DAF6' }, rose: { mark: '#8A2F5D', seat: '#F7D5E4' } },
  dark: { gold: { mark: '#F0C76C', seat: '#4A3D14' }, teal: { mark: '#B4C1FF', seat: '#2C3A86' }, rose: { mark: '#F5B0CD', seat: '#5A2443' } },
};

/** Ordered colour stops for each gradient. */
export interface Washes {
  practice: string[];
  banner: string[];
  /** The Ḥiṣn cover, then the portion card. */
  progress: [string, string];
  reflect: string[];
}

/** Enough for every ready-made theme in light and dark; old picks fall out as new ones are tried. */
const CACHE_MAX = 32;
const cache = new Map<string, Jariya>();

/**
 * Every colour in the app, from one: the Learner's own, or the ready-made theme's. A picked colour makes
 * the whole theme, page included, and is trimmed with gold unless they chose otherwise.
 */
export function palette(
  family: Family,
  dark: boolean,
  highContrast = false,
  colour: string | null = null,
  trim: Trim | null = null,
): Jariya {
  const known: Family = family in RECIPES ? family : 'lapis';
  const key = `${known}:${dark}:${highContrast}:${colour ?? ''}:${trim ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const recipe = colour ? { colour, trim: trim ?? 'gold' } : { ...RECIPES[known], trim: trim ?? RECIPES[known].trim };
  const made: Jariya = { ...dye(known, recipe, dark, highContrast), signs: SIGNS[dark ? 'dark' : 'light'] };
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(key, made);
  return made;
}

export function dayBand(date: Date): DayBand {
  const h = date.getHours();
  if (h >= 4 && h < 11) return 'afterFajr';
  if (h >= 11 && h < 16) return 'midday';
  if (h >= 16 && h < 20) return 'maghrib';
  return 'night';
}

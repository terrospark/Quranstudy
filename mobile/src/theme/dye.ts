import { contrast, withAlpha } from './contrast';
import type { Family, Jariya } from './palettes';

/**
 * One colour in, a whole theme out. Like a dyer's pot: every part of the app is the same dye, taken to
 * a different depth, and gold leaf is laid on top. Each part has a fixed depth (its luminance), and
 * contrast depends on nothing else, so words read the same whatever colour the Learner picks.
 *
 * Worked in OKLCH (even steps of lightness, chroma and hue). Yellow is the exception to "keep the hue":
 * dipped deeper it leans to amber, or to green on its lime side, because plain dark yellow is mud.
 */

/** The ornament laid on the cloth: Jariya's gold, silver, or the picked colour again. */
export type Trim = 'gold' | 'silver' | 'same';
export const TRIMS: readonly Trim[] = ['gold', 'silver', 'same'];
export const isTrim = (value: unknown): value is Trim => TRIMS.includes(value as Trim);

export interface Recipe {
  /** The picked colour, #RRGGBB. */
  colour: string;
  trim: Trim;
  /** The page's own dye where it is not the picked colour: Lapis is blue on cream. Null: the picked colour. */
  page?: { light: string | null; dark: string | null };
}

const CREAM = '#D9C9A0';
/** The ready-made themes, each as one colour, its ornament and its page. */
export const RECIPES: Record<Family, Recipe> = {
  lapis: { colour: '#23389A', trim: 'gold', page: { light: CREAM, dark: null } },
  pearl: { colour: '#C5A266', trim: 'same' },
  aurora: { colour: '#5B3E8C', trim: 'silver' },
  solarEclipse: { colour: '#93461A', trim: 'gold' },
  noor: { colour: '#2559C4', trim: 'same' },
  nightGold: { colour: '#E3BE74', trim: 'same', page: { light: null, dark: '#22305A' } },
  paper: { colour: '#2F5D8C', trim: 'gold', page: { light: CREAM, dark: null } },
};

const GOLD = '#C8922A';
const SILVER = '#9C98A6';
const WHITE = '#FFFFFF';
const BLACK = '#000000';
const TEXT_MIN = 4.5;
const TEXT_MIN_HIGH = 7;
const SHAPE_MIN = 3;
/** Under this chroma a pick has no hue of its own: undyed cloth. */
const NEUTRAL = 0.02;
/** In the dark, a fill brighter than this is kept to buttons: it never floods the portion card. */
const FLOOD = 0.35;

type Rgb = [number, number, number];
interface Lch {
  L: number;
  C: number;
  h: number;
}

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const channel = (hex: string, at: number) => toLinear(parseInt(hex.slice(at, at + 2), 16) / 255);
const linear = (hex: string): Rgb => [channel(hex, 1), channel(hex, 3), channel(hex, 5)];
const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const toHex = (c: Rgb) =>
  `#${c.map((v) => Math.round(clamp(toGamma(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

function toLch([r, g, b]: Rgb): Lch {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    C: Math.hypot(A, B),
    h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360,
  };
}

function fromLch({ L, C, h }: Lch): Rgb {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const drawable = (c: Rgb) => c.every((v) => v >= -0.0005 && v <= 1.0005);

/** The nearest colour a screen can show at this lightness and hue: chroma gives way, never the hue. */
function fit(L: number, C: number, h: number): Rgb {
  const whole = fromLch({ L, C, h });
  if (drawable(whole)) return whole;
  let low = 0;
  let high = C;
  for (let i = 0; i < 10; i += 1) {
    const mid = (low + high) / 2;
    if (drawable(fromLch({ L, C: mid, h }))) low = mid;
    else high = mid;
  }
  return fromLch({ L, C: low, h });
}

/** How far apart two colours look (OKLab distance): about 0.1 is plainly different side by side. */
export function colourGap(one: string, two: string): number {
  const at = (hex: string): Rgb => {
    const { L, C, h } = toLch(linear(hex));
    return [L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)];
  };
  const a = at(one);
  const b = at(two);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Hue in degrees and chroma of a colour, for tests and for naming it. */
export const hueOf = (hex: string): { h: number; C: number } => {
  const { h, C } = toLch(linear(hex));
  return { h, C };
};

interface Pot extends Lch {
  hex: string;
  Y: number;
  neutral: boolean;
  /** Gold and copper picks: shown as leaf on dark cloth, never darkened into brown cloth. */
  leaf: boolean;
  /** Already the colour of real gold, so gold ornament is the pick itself. Bright yellow is not. */
  metal: boolean;
  /** The pot's colour at luminance Y, with no more chroma than `most`. */
  dip: (Y: number, most?: number) => string;
}

function pot(picked: string): Pot {
  const hex = picked.toUpperCase();
  const raw = linear(hex);
  const own = toLch(raw);
  const Y = luminance(raw);
  const neutral = own.C < NEUTRAL;
  const top = Math.max(...raw, 0.002);
  const dyed = raw.map((v) => clamp(v, 0.02 * top, 0.96)) as Rgb;
  const strength = (power: number) => dyed.map((v) => v ** Math.exp(power)) as Rgb;
  // Yellow leans to amber as it deepens, and its lime side to green.
  const toAmber = neutral || own.h < 70 ? 0 : clamp((113 - own.h) / 4, 0, 1);
  const toGreen = neutral || own.h > 142 ? 0 : clamp((own.h - 113) / 5, 0, 1);

  const dip = (target: number, most = 0.4): string => {
    if (Math.abs(target - Y) < 1e-6 && own.C <= most) return hex;
    let C = own.C;
    if (!neutral) {
      // Repeated dips multiply what the cloth already absorbs: one common power on all three channels.
      let low = -9;
      let high = 9;
      for (let i = 0; i < 18; i += 1) {
        const mid = (low + high) / 2;
        if (luminance(strength(mid)) > target) low = mid;
        else high = mid;
      }
      C = toLch(strength(low)).C;
    }
    C = Math.min(C, most);
    const depth = target < Y ? (Y - target) / Y : 0;
    const h = own.h + ((70 - own.h) * toAmber + (142 - own.h) * toGreen) * depth ** 0.7;
    let low = 0;
    let high = 1;
    let out = fit(0.5, C, h);
    for (let i = 0; i < 14; i += 1) {
      const L = (low + high) / 2;
      out = fit(L, C, h);
      if (luminance(out) > target) high = L;
      else low = L;
    }
    return toHex(out);
  };

  const golden = !neutral && own.h >= 55 && own.h <= 118;
  return { ...own, hex, Y, neutral, leaf: golden && own.C >= 0.06, metal: golden && own.C >= 0.04 && own.C <= 0.15 && own.h <= 100, dip };
}

/** The pot's colour moved only as far as it must to read at `min` on every ground. Solved, not searched. */
function until(p: Pot, grounds: string[], min: number, deeper: boolean, from = p.Y): string {
  const Ys = grounds.map((g) => luminance(linear(g)));
  const need = min * 1.02;
  const limit = deeper ? (Math.min(...Ys) + 0.05) / need - 0.05 : (Math.max(...Ys) + 0.05) * need - 0.05;
  const Y = clamp(deeper ? Math.min(from, limit) : Math.max(from, limit), 0, 1);
  return Y === p.Y ? p.hex : p.dip(Y);
}

/** Luminance and most chroma of each plain part, light and dark. */
const LIGHT = { bg: [0.885, 0.016], card: [0.975, 0.005], border: [0.7, 0.025], tint: [0.79, 0.045], ink: [0.012, 0.04], soft: [0.055, 0.04], muted: [0.1, 0.035] } as const;
const DARK = { bg: [0.0075, 0.04], card: [0.0145, 0.05], border: [0.047, 0.06], tint: [0.034, 0.07], ink: [0.88, 0.012], soft: [0.64, 0.03], muted: [0.4, 0.04] } as const;

/** Warm cloth in the dark is brown cloth, so a yellow, orange or red page takes far less dye there. */
const warmth = (p: Pot) => (p.neutral ? 1 : p.h >= 45 && p.h <= 125 ? 0.3 : p.h < 45 || p.h > 350 ? 0.65 : 1);

/** As the gloss lights the Hisn cover (see lacquer.ts): white must still read on the brightest part. */
const underGloss = (hex: string): string => {
  const lift = (c: string, t: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - t) + 255 * t).toString(16).padStart(2, '0')).join('')}`;
  return lift(lift(hex, 0.1), 0.16);
};

function coverOf(p: Pot, night: Pot, highContrast: boolean): string {
  if (p.leaf) return night.dip(0.012, 0.03);
  if (p.neutral) return p.dip(0.02, 0.02);
  let Y = Math.min(p.Y, 0.1);
  let cover = Y === p.Y && p.C <= 0.16 ? p.hex : p.dip(Y, 0.16);
  for (let i = 0; i < 90 && contrast(WHITE, underGloss(cover)) < (highContrast ? 7 : 5.5); i += 1) {
    Y *= 0.92;
    cover = p.dip(Y, 0.16);
  }
  return cover;
}

/** The error red that reads here and is plainly not the theme's own colour, so a red theme still shows a fault. */
function errorOf(dark: boolean, grounds: string[], own: string[], min: number): string {
  const reds = dark ? ['#F28B82', '#FFB4A8', '#FFD5CC'] : ['#B3261E', '#8C1028', '#5F0A1C'];
  const gap = (red: string) => Math.min(...own.map((c) => colourGap(red, c)));
  const readable = reds.filter((red) => grounds.every((g) => contrast(red, g) >= min));
  const from = readable.length ? readable : reds;
  return from.find((red) => gap(red) >= 0.1) ?? from.reduce((a, b) => (gap(b) > gap(a) ? b : a));
}

export function dye(family: Family, { colour, trim, page }: Recipe, dark: boolean, highContrast = false): Omit<Jariya, 'signs'> {
  const p = pot(colour);
  const pageColour = dark ? page?.dark : page?.light;
  const cloth = pageColour ? pot(pageColour) : p;
  // Behind gold leaf the cover is the theme's night in light mode too, never gold darkened to brown.
  const night = page?.dark ? pot(page.dark) : cloth;
  const min = highContrast ? TEXT_MIN_HIGH : TEXT_MIN;
  const depths = dark ? DARK : LIGHT;
  const plain = (from: Pot, part: keyof typeof LIGHT) => from.dip(depths[part][0], depths[part][1] * (dark ? warmth(from) : 1));

  const bg = plain(cloth, 'bg');
  const card = plain(cloth, 'card');
  const tintFill = plain(p, 'tint');
  const ink = !dark && highContrast ? cloth.dip(0.004, 0.04) : plain(cloth, 'ink');
  const soft = plain(cloth, 'soft');
  const muted = highContrast ? soft : plain(cloth, 'muted');
  /** Words and knobs sit on this one, so Increase Contrast strengthens the edges and leaves it alone. */
  const track = plain(cloth, 'border');
  const border = highContrast ? muted : track;

  // White, grey and black picks stand against the page: charcoal on light, near-white on dark.
  const neutralY = p.Y > 0.75 ? 0.02 : Math.min(p.Y, 0.13);
  const accent = until(p, [bg, card, tintFill], min, !dark, p.neutral && !dark ? neutralY : p.Y);

  // The fill is the pick itself, moved only until it stands off the page, then until a label reads on it.
  let fill: string;
  if (!p.neutral) fill = until(p, [bg, card], SHAPE_MIN, !dark);
  else if (!dark) fill = neutralY === p.Y ? p.hex : p.dip(neutralY, NEUTRAL);
  else if (p.Y < 0.142) fill = p.dip(0.8, NEUTRAL);
  else fill = p.Y < 0.3 ? p.dip(0.35, NEUTRAL) : p.hex;
  const deepInk = p.dip(0.006, 0.03);
  const inkFor = (ground: string) => [WHITE, deepInk, BLACK].find((c) => contrast(c, ground) >= min);
  for (let Y = luminance(linear(fill)), i = 0; !inkFor(fill) && i < 30; i += 1) {
    Y *= dark ? 1.06 : 0.94;
    fill = p.dip(Y);
  }
  const buttonInk = inkFor(fill) ?? BLACK;
  const hero = dark && luminance(linear(fill)) > FLOOD ? tintFill : fill;

  // The ornament. A pick that is gold already is its own gold leaf; an undyed one has no colour to repeat.
  const leaf = trim === 'same' || (trim === 'gold' && p.metal) ? p : pot(trim === 'silver' ? SILVER : GOLD);
  const plainLeaf = leaf === p && p.neutral;
  const goldFaint = leaf.dip(dark ? 0.03 : 0.84, 0.05);
  const gold = plainLeaf ? accent : until(leaf, [bg, card], SHAPE_MIN, !dark);
  const goldText = plainLeaf ? accent : until(leaf, [bg, card, goldFaint], min, !dark);

  return {
    family,
    dark,
    highContrast,
    bg,
    ink,
    soft,
    muted,
    accent,
    buttonFill: fill,
    buttonInk,
    tintFill,
    tintInk: accent,
    ringTrack: track,
    outline: highContrast ? ink : muted,
    glassTop: withAlpha(card, 0.96),
    glassBottom: withAlpha(card, 0.72),
    glassEdge: border,
    glassHighlight: dark ? 'rgba(255,255,255,0.14)' : WHITE,
    glassShadow: dark ? null : { color: withAlpha(ink, 0.12), blur: 24, y: 8 },
    surface: card,
    stream2: p.dip(dark ? 0.22 : 0.24),
    stream3: goldText,
    error: errorOf(dark, [bg, card], [accent, fill], min),
    right: dark ? '#7BD8A4' : '#17693F',
    rightInk: dark ? '#06210F' : WHITE,
    sky: { afterFajr: card, midday: card, maghrib: goldFaint, night: card },
    card,
    cardBorder: border,
    sheet: card,
    gold,
    goldText,
    goldBadge: withAlpha(gold, 0.35),
    goldFaint,
    track,
    tabActive: fill,
    tabActiveInk: buttonInk,
    chipOn: fill,
    teal: accent,
    tealGraphic: accent,
    tealInk: accent,
    tealDeep: accent,
    tealOutline: withAlpha(accent, 0.4),
    flame: gold,
    flameText: goldText,
    washes: { practice: [bg, card], banner: [card, goldFaint], progress: [coverOf(p, night, highContrast), hero], reflect: [card, bg] },
  };
}

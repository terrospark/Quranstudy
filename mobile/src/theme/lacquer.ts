import { blend, contrast, withAlpha } from './contrast';
import type { Jariya } from './palettes';

/**
 * The lacquered cover of Ḥiṣn al-Muslim, worked out from the theme: a deep ground from the theme's own
 * progress wash (see coverBase), and its gold beaten lighter until it reads on that ground. No colour is typed here, so
 * every family and accent gets its own cover.
 */
export interface Lacquer {
  /** False where decoration is off: one solid ground, no gloss, pattern or shadow. */
  glossy: boolean;
  /** The ground, lit edge to foot. */
  fill: [string, string, string];
  ground: string;
  foot: string;
  /** Text on the ground, and quieter text on it. */
  paper: string;
  soft: string;
  /** The gilding: in shadow, as laid, and where the light strikes. */
  metalLo: string;
  metal: string;
  metalHi: string;
  /** The binding flap, lit corner to far corner, and what is drawn on it. */
  flap: [string, string, string];
  onFlap: string;
}

const WHITE = '#FFFFFF';
const BLACK = '#000000';
/** How strongly the curved gloss lies over the ground, at its brightest. */
export const GLOSS = 0.16;
const LIT = 0.1;
const PAPER_MIN = 5.5;
const TEXT_MIN = 4.5;

/** `to` laid over `from` at strength `t`. A translucent `to` is first settled on `from`, so its own alpha still counts. */
export const mix = (from: string, to: string, t: number): string => blend(withAlpha(blend(to, from), t), from);

/** The brightest the ground gets under the gloss: every text colour is measured against this. */
export const brightest = (ground: string, glossy: boolean): string => (glossy ? mix(mix(ground, WHITE, LIT), WHITE, GLOSS) : ground);

const isWarm = (hex: string): boolean => parseInt(hex.slice(1, 3), 16) > parseInt(hex.slice(5, 7), 16);

/**
 * The colour the cover is dyed from. Usually the theme's progress wash, but where that wash is the theme's own
 * gold (Night & Gold, Paper in the dark) darkening it gives brown: there it is the wash's blue end, or the
 * card. An accent the Learner picked is always deep enough for the cover's text, so it is kept.
 */
function coverBase(j: Jariya, paper: string): string {
  const [first, second] = j.washes.progress.map((c) => blend(c, j.bg));
  const isGold = isWarm(first) && first.toLowerCase() === blend(j.gold, j.bg).toLowerCase();
  if (!isGold) return first;
  if (second && !isWarm(second)) return second;
  return contrast(paper, first) < TEXT_MIN ? blend(j.card, j.bg) : first;
}

export function lacquer(j: Jariya, glossOn: boolean): Lacquer {
  const glossy = glossOn && !j.highContrast;
  const paper = j.dark ? blend(j.ink, BLACK) : WHITE;
  const base = coverBase(j, paper);
  const paperMin = j.highContrast ? 7 : PAPER_MIN;

  let ground = base;
  for (let k = 0; k < 0.9 && contrast(paper, brightest(ground, glossy)) < paperMin; k += 0.02) ground = mix(base, BLACK, k + 0.02);
  const lit = brightest(ground, glossy);

  const gold = blend(j.gold, j.bg);
  let m = 0.32;
  while (m < 1 && contrast(mix(gold, WHITE, m), lit) < (j.highContrast ? 7 : TEXT_MIN)) m = Math.min(1, m + 0.02);
  const metal = mix(gold, WHITE, m);
  let s = 0.2;
  while (s > 0 && contrast(mix(paper, ground, s), lit) < TEXT_MIN) s = Math.max(0, s - 0.02);

  const foot = mix(ground, BLACK, 0.38);
  const metalHi = mix(gold, WHITE, Math.max(0.66, m));
  const onFlap = mix(ground, BLACK, 0.5);
  // The flap's far corner is the gold in shadow, but never so deep that the icon on it is lost.
  const shade = mix(gold, BLACK, j.dark ? 0.12 : 0.04);
  let far = shade;
  for (let k = 0.02; k <= 1 && contrast(onFlap, far) < TEXT_MIN; k += 0.02) far = mix(shade, WHITE, k);
  return {
    glossy,
    fill: glossy ? [mix(ground, WHITE, LIT), ground, foot] : [ground, ground, ground],
    ground,
    foot,
    paper,
    soft: mix(paper, ground, s),
    metalLo: mix(gold, BLACK, 0.2),
    metal,
    metalHi,
    flap: glossy ? [metalHi, metal, far] : [metal, metal, metal],
    onFlap,
  };
}

/**
 * The streak card's ground, top to foot: warm at the foot in a light theme, lit from above in a dark one.
 * Always solid colours (a drawing on the phone ignores the alpha of a gradient's stop), and never so
 * strong that the card's quiet words are lost on it.
 */
export function streakGround(j: Jariya): [string, string, string] {
  const card = blend(j.card, j.bg);
  const warm = blend(j.goldFaint, card);
  const stops = j.dark ? [mix(card, WHITE, 0.09), card, mix(card, BLACK, 0.18)] : [card, mix(card, warm, 0.5), warm];
  const readable = (stop: string) => {
    let out = stop;
    for (let k = 0.05; k <= 1 && contrast(j.soft, out) < TEXT_MIN; k += 0.05) out = mix(stop, card, k);
    return out;
  };
  return [readable(stops[0]!), readable(stops[1]!), readable(stops[2]!)];
}

/** A grace day's link: its two halves, and the lozenge that tells it apart, at 3 to 1 or more on both. */
export function graceLink(j: Jariya): { upper: string; lower: string; mark: string } {
  const mark = j.dark ? j.bg : WHITE;
  let shade = 0.28;
  while (shade > 0 && contrast(mark, mix(j.accent, BLACK, shade)) < 3) shade = Math.max(0, shade - 0.02);
  return { upper: j.accent, lower: mix(j.accent, BLACK, shade), mark };
}

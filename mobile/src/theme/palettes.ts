import { blend, contrast, withAlpha } from './contrast';

export type Family =
  | 'lapis'
  | 'pearl'
  | 'aurora'
  | 'desertSand'
  | 'arcticPearl'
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
}

/** Ordered colour stops for each gradient. */
export interface Washes {
  practice: string[];
  banner: string[];
  progress: string[];
  reflect: string[];
}

type Extras = Pick<
  Jariya,
  | 'card'
  | 'cardBorder'
  | 'sheet'
  | 'gold'
  | 'goldText'
  | 'goldBadge'
  | 'goldFaint'
  | 'track'
  | 'tabActive'
  | 'tabActiveInk'
  | 'chipOn'
  | 'teal'
  | 'tealGraphic'
  | 'tealInk'
  | 'tealDeep'
  | 'tealOutline'
  | 'flame'
  | 'flameText'
  | 'washes'
>;
type Base = Omit<Jariya, 'highContrast' | 'outline' | 'surface' | 'tintFill' | 'tintInk' | keyof Extras>;
type FullBase = Base & Extras;

const darkGlass = {
  glassTop: 'rgba(255,255,255,0.12)',
  glassBottom: 'rgba(255,255,255,0.03)',
  glassHighlight: 'rgba(255,255,255,0.14)',
  glassShadow: null,
  error: '#F28B82',
};
const lightGlass = {
  glassTop: 'rgba(255,255,255,0.95)',
  glassBottom: 'rgba(255,255,255,0.66)',
  glassHighlight: '#FFFFFF',
  error: '#B3261E',
};

const noorDark: Base = {
  family: 'noor',
  dark: true,
  bg: '#0A0C10',
  ink: '#F3F5F8',
  soft: '#C9D0D9',
  muted: '#9AA3AF',
  accent: '#9CC3FF',
  buttonFill: '#9CC3FF',
  buttonInk: '#0A0C10',
  stream2: '#8FB4E8',
  stream3: '#C9A0DC',
  ringTrack: 'rgba(255,255,255,0.12)',
  glassEdge: 'rgba(255,255,255,0.14)',
  ...darkGlass,
  sky: { afterFajr: '#1C3550', midday: '#2A2C33', maghrib: '#3A2A1E', night: '#191C3A' },
};

const noorLight: Base = {
  family: 'noor',
  dark: false,
  bg: '#F4F6F9',
  ink: '#0D1117',
  soft: '#3A4350',
  muted: '#5B6573',
  accent: '#2559C4',
  buttonFill: '#2559C4',
  buttonInk: '#FFFFFF',
  stream2: '#2C7A6B',
  stream3: '#7A4E9A',
  ringTrack: 'rgba(13,17,23,0.08)',
  glassEdge: 'rgba(13,17,23,0.07)',
  glassShadow: { color: 'rgba(13,17,23,0.10)', blur: 26, y: 8 },
  ...lightGlass,
  sky: { afterFajr: '#D3E4FA', midday: '#ECEDEF', maghrib: '#F6DCC4', night: '#D9DCF2' },
};

const goldDark: Base = {
  family: 'nightGold',
  dark: true,
  bg: '#0B1020',
  ink: '#F4EFE6',
  soft: '#D6CFC2',
  muted: '#A49C8D',
  accent: '#E3BE74',
  buttonFill: '#E3BE74',
  buttonInk: '#1A1405',
  stream2: '#8FB4E8',
  stream3: '#C9A0DC',
  ringTrack: 'rgba(255,255,255,0.10)',
  glassEdge: 'rgba(227,190,116,0.20)',
  ...darkGlass,
  sky: { afterFajr: '#22305A', midday: '#2B2A33', maghrib: '#4A321A', night: '#171C3F' },
};

const goldLight: Base = {
  family: 'nightGold',
  dark: false,
  bg: '#F7F1E6',
  ink: '#1B1A17',
  soft: '#3F3A31',
  muted: '#6D6455',
  accent: '#7C5409',
  buttonFill: '#7C5409',
  buttonInk: '#FFFFFF',
  stream2: '#2C6E8F',
  stream3: '#7A4E9A',
  ringTrack: 'rgba(27,26,23,0.08)',
  glassEdge: 'rgba(27,26,23,0.07)',
  glassShadow: { color: 'rgba(27,26,23,0.10)', blur: 26, y: 8 },
  ...lightGlass,
  sky: { afterFajr: '#F3DDB3', midday: '#EFE9DD', maghrib: '#F2D2B0', night: '#DED9EC' },
};

const paperLight: FullBase = {
  family: 'paper',
  dark: false,
  bg: '#F5F2EA',
  ink: '#14202D',
  soft: '#4A5666',
  muted: '#5C6878',
  accent: '#2F5D8C',
  buttonFill: '#2F5D8C',
  buttonInk: '#FFFFFF',
  stream2: '#1A6B4F',
  stream3: '#7C5A18',
  ringTrack: '#DCD6C8',
  glassTop: '#FBF9F4',
  glassBottom: '#FBF9F4',
  glassEdge: '#DCD6C8',
  glassHighlight: '#FBF9F4',
  glassShadow: { color: 'rgba(20, 32, 45, 0.07)', blur: 18, y: 5 },
  error: '#B3261E',
  sky: { afterFajr: '#FBF9F4', midday: '#FBF9F4', maghrib: '#F7EBD7', night: '#EAE7DC' },
  card: '#FBF9F4',
  cardBorder: '#DCD6C8',
  sheet: '#FBF9F4',
  gold: '#9A701E',
  goldText: '#7D5912',
  goldBadge: '#D4AF63',
  goldFaint: '#F2E9D3',
  track: '#DCD6C8',
  tabActive: '#2F5D8C',
  tabActiveInk: '#FFFFFF',
  chipOn: '#2F5D8C',
  teal: '#145C43',
  tealGraphic: '#1D7557',
  tealInk: '#145C43',
  tealDeep: '#14202D',
  tealOutline: '#4A5666',
  flame: '#9A701E',
  flameText: '#7D5912',
  washes: {
    practice: ['#F5F2EA', '#EFE9DA'],
    banner: ['#FBF9F4', '#F7F0DF'],
    progress: ['#145C43', '#1D7557'],
    reflect: ['#FBF9F4', '#F9F4E8'],
  },
};

const paperDark: FullBase = {
  family: 'paper',
  dark: true,
  bg: '#0E141B',
  ink: '#E9E4D8',
  soft: '#A3AEBB',
  muted: '#8E99A6',
  accent: '#8DB8EA',
  buttonFill: '#8DB8EA',
  buttonInk: '#0E141B',
  stream2: '#8DB8EA',
  stream3: '#C9A0DC',
  ringTrack: '#2A3441',
  glassTop: '#161E27',
  glassBottom: '#161E27',
  glassEdge: '#2A3441',
  glassHighlight: '#161E27',
  glassShadow: null,
  error: '#F28B82',
  sky: { afterFajr: '#161E27', midday: '#161E27', maghrib: '#161E27', night: '#161E27' },
  card: '#161E27',
  cardBorder: '#2A3441',
  sheet: '#161E27',
  gold: '#E2BA64',
  goldText: '#E8C97F',
  goldBadge: '#9E7D38',
  goldFaint: '#1E252D',
  track: '#2A3441',
  tabActive: '#8DB8EA',
  tabActiveInk: '#0E141B',
  chipOn: '#8DB8EA',
  teal: '#52C093',
  tealGraphic: '#52C093',
  tealInk: '#7AD6B1',
  tealDeep: '#E9E4D8',
  tealOutline: '#A3AEBB',
  flame: '#E2BA64',
  flameText: '#E8C97F',
  washes: {
    practice: ['#0E141B', '#141D26'],
    banner: ['#161E27', '#1B2530'],
    progress: ['#E2BA64', '#C69C43'],
    reflect: ['#161E27', '#1B2530'],
  },
};

/** Lapis and lamp gold: the default. Gold is for marks and fills; text uses goldText. */
const lapisLight: FullBase = {
  family: 'lapis',
  dark: false,
  bg: '#F4F2EC',
  ink: '#141A33',
  soft: '#3D4460',
  muted: '#565C76',
  accent: '#23389A',
  buttonFill: '#23389A',
  buttonInk: '#FFFFFF',
  stream2: '#23389A',
  stream3: '#7A5610',
  ringTrack: '#DDDEE7',
  glassTop: '#FFFFFF',
  glassBottom: '#FFFFFF',
  glassEdge: '#DDDEE7',
  glassHighlight: '#FFFFFF',
  glassShadow: { color: 'rgba(20, 26, 51, 0.08)', blur: 26, y: 8 },
  error: '#B3261E',
  sky: { afterFajr: '#FFFFFF', midday: '#FFFFFF', maghrib: '#F7E9C4', night: '#E7EAF7' },
  card: '#FFFFFF',
  cardBorder: '#DDDEE7',
  sheet: '#FFFFFF',
  gold: '#C8922A',
  goldText: '#7A5610',
  goldBadge: '#C8922A',
  goldFaint: '#F7E9C4',
  track: '#DDDEE7',
  tabActive: '#23389A',
  tabActiveInk: '#FFFFFF',
  chipOn: '#23389A',
  teal: '#141E5C',
  tealGraphic: '#23389A',
  tealInk: '#141E5C',
  tealDeep: '#141A33',
  tealOutline: '#565C76',
  flame: '#C8922A',
  flameText: '#7A5610',
  washes: {
    practice: ['#F4F2EC', '#E7EAF7'],
    banner: ['#FFFFFF', '#F7E9C4'],
    progress: ['#141E5C', '#23389A'],
    reflect: ['#FFFFFF', '#E7EAF7'],
  },
};

const lapisDark: FullBase = {
  family: 'lapis',
  dark: true,
  bg: '#0D1230',
  ink: '#F1F2F8',
  soft: '#D3D7E8',
  muted: '#B3B8D1',
  accent: '#9DAEFF',
  buttonFill: '#9DAEFF',
  buttonInk: '#0D1230',
  stream2: '#9DAEFF',
  stream3: '#E0B458',
  ringTrack: '#2F3768',
  glassTop: '#171D45',
  glassBottom: '#171D45',
  glassEdge: '#2F3768',
  glassHighlight: '#171D45',
  glassShadow: null,
  error: '#F28B82',
  sky: { afterFajr: '#171D45', midday: '#171D45', maghrib: '#171D45', night: '#171D45' },
  card: '#171D45',
  cardBorder: '#2F3768',
  sheet: '#171D45',
  gold: '#E0B458',
  goldText: '#E0B458',
  goldBadge: '#E0B458',
  goldFaint: '#3A3114',
  track: '#2F3768',
  tabActive: '#9DAEFF',
  tabActiveInk: '#0D1230',
  chipOn: '#9DAEFF',
  teal: '#C9D2FF',
  tealGraphic: '#9DAEFF',
  tealInk: '#C9D2FF',
  tealDeep: '#F1F2F8',
  tealOutline: '#B3B8D1',
  flame: '#E0B458',
  flameText: '#E0B458',
  washes: {
    practice: ['#0D1230', '#171D45'],
    banner: ['#171D45', '#222A5C'],
    progress: ['#222A5C', '#3F56C8'],
    reflect: ['#171D45', '#222A5C'],
  },
};

/**
 * NOOR ambient-glass themes (2026-11-28 brief): no green or blue anywhere. Each theme names
 * only its own colours; the rest is derived the same way for all of them.
 */
interface NoorSpec {
  family: Family;
  dark: boolean;
  bg: string;
  /** Raised surface: cards, sheets, glass. */
  card: string;
  border: string;
  ink: string;
  soft: string;
  muted: string;
  /** Action colour, readable as text on bg and card. */
  accent: string;
  buttonInk: string;
  /** Decorative metal for marks and fills (not text). */
  metal: string;
  /** Metal dark or light enough to be text. */
  metalText: string;
  /** Supporting accent (lavender, silver, sandstone…), used for the third stream. */
  support: string;
  /** Faint wash of the metal, for badges and highlights. */
  wash: string;
}

function noorTheme(s: NoorSpec): FullBase {
  const glass = s.dark
    ? { glassTop: s.card, glassBottom: s.card, glassHighlight: withAlpha(s.ink, 0.1), glassShadow: null, error: '#F28B82' }
    : {
        glassTop: s.card,
        glassBottom: s.card,
        glassHighlight: '#FFFFFF',
        glassShadow: { color: withAlpha(s.ink, 0.08), blur: 28, y: 10 },
        error: '#B3261E',
      };
  return {
    family: s.family,
    dark: s.dark,
    bg: s.bg,
    ink: s.ink,
    soft: s.soft,
    muted: s.muted,
    accent: s.accent,
    buttonFill: s.accent,
    buttonInk: s.buttonInk,
    stream2: s.accent,
    stream3: s.support,
    ringTrack: s.border,
    glassEdge: s.border,
    ...glass,
    sky: { afterFajr: s.card, midday: s.card, maghrib: s.wash, night: s.card },
    card: s.card,
    cardBorder: s.border,
    sheet: s.card,
    gold: s.metal,
    goldText: s.metalText,
    goldBadge: s.metal,
    goldFaint: s.wash,
    track: s.border,
    tabActive: s.accent,
    tabActiveInk: s.buttonInk,
    chipOn: s.accent,
    teal: s.accent,
    tealGraphic: s.accent,
    tealInk: s.accent,
    tealDeep: s.ink,
    tealOutline: s.muted,
    flame: s.metal,
    flameText: s.metalText,
    washes: {
      practice: [s.bg, s.card],
      banner: [s.card, s.wash],
      // Today's hero sits on this, so both stops carry the same ink: obsidian in light, the metal wash in dark.
      progress: s.dark ? [s.wash, s.border] : [s.ink, s.soft],
      reflect: [s.card, s.bg],
    },
  };
}

/** Pearl & Obsidian: warm pearl, charcoal, champagne gold, muted lavender. Dark is Midnight Obsidian. */
const pearlLight = noorTheme({
  family: 'pearl',
  dark: false,
  bg: '#F6F2EA',
  card: '#FFFDF8',
  border: '#E4DCCD',
  ink: '#1F1D1A',
  soft: '#45403A',
  muted: '#5F5950',
  accent: '#765722',
  buttonInk: '#FFFFFF',
  metal: '#C5A266',
  metalText: '#765722',
  support: '#6E5F95',
  wash: '#F3E8D2',
});
const pearlDark = noorTheme({
  family: 'pearl',
  dark: true,
  bg: '#0B0B0D',
  card: '#17171A',
  border: '#2C2B30',
  ink: '#F2EEE6',
  soft: '#D0CABF',
  muted: '#A49E93',
  accent: '#E2C88F',
  buttonInk: '#17130A',
  metal: '#E2C88F',
  metalText: '#E2C88F',
  support: '#B8A9E0',
  wash: '#2A2416',
});

/** Aurora: dark plum, muted violet and silver. */
const auroraLight = noorTheme({
  family: 'aurora',
  dark: false,
  bg: '#F4F0F6',
  card: '#FFFFFF',
  border: '#E3DAE9',
  ink: '#221A29',
  soft: '#4A3F55',
  muted: '#645A6E',
  accent: '#5B3E8C',
  buttonInk: '#FFFFFF',
  metal: '#9C93A8',
  metalText: '#5D5468',
  support: '#7A6E86',
  wash: '#ECE3F3',
});
const auroraDark = noorTheme({
  family: 'aurora',
  dark: true,
  bg: '#1A1220',
  card: '#251A2D',
  border: '#3B2D46',
  ink: '#F3EEF6',
  soft: '#D7CDDE',
  muted: '#AFA4B8',
  accent: '#C9B6F0',
  buttonInk: '#1A1220',
  metal: '#C8C6D2',
  metalText: '#D2D0DA',
  support: '#C8C6D2',
  wash: '#33243E',
});

/** Desert Sand: warm beige, sandstone and bronze. */
const sandLight = noorTheme({
  family: 'desertSand',
  dark: false,
  bg: '#F3EBDD',
  card: '#FBF6EC',
  border: '#E1D3BC',
  ink: '#2A2118',
  soft: '#4E4234',
  muted: '#655847',
  accent: '#7C4C1C',
  buttonInk: '#FFFFFF',
  metal: '#B8873F',
  metalText: '#74501B',
  support: '#8F6A4A',
  wash: '#F0E0C4',
});
const sandDark = noorTheme({
  family: 'desertSand',
  dark: true,
  bg: '#1C1611',
  card: '#28201A',
  border: '#3E3227',
  ink: '#F3EADB',
  soft: '#D6C9B4',
  muted: '#ADA18A',
  accent: '#DBA86D',
  buttonInk: '#1C1611',
  metal: '#D9A15A',
  metalText: '#DFAE6E',
  support: '#C9A27E',
  wash: '#35281B',
});

/** Arctic Pearl: soft white, silver and muted lilac. */
const arcticLight = noorTheme({
  family: 'arcticPearl',
  dark: false,
  bg: '#F6F6F9',
  card: '#FFFFFF',
  border: '#E2E2EA',
  ink: '#1A1B22',
  soft: '#3F4150',
  muted: '#5A5C6B',
  accent: '#674D8C',
  buttonInk: '#FFFFFF',
  metal: '#A8A9B6',
  metalText: '#585A68',
  support: '#7B7290',
  wash: '#ECE8F3',
});
const arcticDark = noorTheme({
  family: 'arcticPearl',
  dark: true,
  bg: '#121318',
  card: '#1C1D24',
  border: '#2F313B',
  ink: '#F1F1F5',
  soft: '#CECFD9',
  muted: '#A4A6B4',
  accent: '#C8B7E7',
  buttonInk: '#121318',
  metal: '#C3C4CF',
  metalText: '#CFD0DA',
  support: '#B9AED3',
  wash: '#262431',
});

/** Solar Eclipse: dark charcoal, copper and warm gold. */
const eclipseLight = noorTheme({
  family: 'solarEclipse',
  dark: false,
  bg: '#F7F0E7',
  card: '#FFFBF5',
  border: '#E7D9C8',
  ink: '#221A14',
  soft: '#48392E',
  muted: '#625245',
  accent: '#93461A',
  buttonInk: '#FFFFFF',
  metal: '#D29A3A',
  metalText: '#7C5310',
  support: '#A0582E',
  wash: '#F6E3C8',
});
const eclipseDark = noorTheme({
  family: 'solarEclipse',
  dark: true,
  bg: '#141210',
  card: '#201C19',
  border: '#362F29',
  ink: '#F4ECE2',
  soft: '#D7CBBC',
  muted: '#AEA191',
  accent: '#E39A63',
  buttonInk: '#141210',
  metal: '#E6B85C',
  metalText: '#E6B85C',
  support: '#D38A5C',
  wash: '#2F2416',
});

/** The Sand tokens for the older families, filled from what they already have. */
function extrasFrom(base: Base, surface: string, outline: string): Extras {
  return {
    card: surface,
    cardBorder: withAlpha(outline, 0.2),
    sheet: surface,
    gold: base.accent,
    goldText: base.accent,
    goldBadge: withAlpha(base.accent, 0.35),
    goldFaint: withAlpha(base.accent, 0.15),
    track: base.ringTrack,
    tabActive: withAlpha(base.accent, 0.18),
    tabActiveInk: base.ink,
    chipOn: base.buttonFill,
    teal: base.accent,
    tealGraphic: base.accent,
    tealInk: base.accent,
    tealDeep: base.ink,
    tealOutline: withAlpha(base.accent, 0.4),
    flame: base.accent,
    flameText: base.accent,
    washes: {
      practice: [base.bg, base.sky.afterFajr],
      banner: [base.sky.night, base.sky.maghrib],
      progress: [base.accent, base.stream2],
      reflect: [base.sky.midday, base.bg],
    },
  };
}

const bases: Record<Family, { light: Base | FullBase; dark: Base | FullBase }> = {
  noor: { light: noorLight, dark: noorDark },
  nightGold: { light: goldLight, dark: goldDark },
  paper: { light: paperLight, dark: paperDark },
  lapis: { light: lapisLight, dark: lapisDark },
  pearl: { light: pearlLight, dark: pearlDark },
  aurora: { light: auroraLight, dark: auroraDark },
  desertSand: { light: sandLight, dark: sandDark },
  arcticPearl: { light: arcticLight, dark: arcticDark },
  solarEclipse: { light: eclipseLight, dark: eclipseDark },
};

const isFull = (base: Base | FullBase): base is FullBase => 'washes' in base;

const cache = new Map<string, Jariya>();

export function palette(family: Family, dark: boolean, highContrast = false): Jariya {
  const safeFamily: Family = bases[family] ? family : 'lapis';
  const key = `${safeFamily}:${dark}:${highContrast}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const pair = bases[safeFamily];
  const base = dark ? pair.dark : pair.light;
  const outline = base.muted;
  const surface = blend(base.glassTop, base.bg);
  const full: FullBase = isFull(base) ? base : { ...base, ...extrasFrom(base, surface, outline) };
  const tintFill = blend(withAlpha(full.accent, 0.14), full.bg);
  const tintInk = contrast(full.accent, tintFill) >= 4.5 ? full.accent : full.ink;
  const built: Jariya = highContrast
    ? {
        ...full,
        tintFill,
        tintInk,
        highContrast,
        muted: base.soft,
        outline: base.ink,
        cardBorder: withAlpha(base.ink, dark ? 0.48 : 0.32),
        glassEdge: withAlpha(base.ink, dark ? 0.38 : 0.26),
        ringTrack: withAlpha(base.ink, dark ? 0.3 : 0.2),
        surface,
      }
    : { ...full, tintFill, tintInk, highContrast, outline, surface };
  cache.set(key, built);
  return built;
}

export function dayBand(date: Date): DayBand {
  const h = date.getHours();
  if (h >= 4 && h < 11) return 'afterFajr';
  if (h >= 11 && h < 16) return 'midday';
  if (h >= 16 && h < 20) return 'maghrib';
  return 'night';
}

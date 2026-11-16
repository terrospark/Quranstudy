import { blend, withAlpha } from './contrast';

export type Family = 'noor' | 'nightGold' | 'paper';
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
type Base = Omit<Jariya, 'highContrast' | 'outline' | 'surface' | keyof Extras>;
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
  buttonFill: '#F3F5F8',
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
  accent: '#2F6BD8',
  buttonFill: '#0D1117',
  buttonInk: '#F4F6F9',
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
  accent: '#845A0A',
  buttonFill: '#1B1A17',
  buttonInk: '#F7F1E6',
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
  ink: '#13241C',
  soft: '#4A5A52',
  muted: '#4A5A52',
  accent: '#0F7A55',
  buttonFill: '#0F7A55',
  buttonInk: '#FFFFFF',
  stream2: '#0F7A55',
  stream3: '#7A4E9A',
  ringTrack: '#DCD6C8',
  glassTop: '#FBF9F4',
  glassBottom: '#FBF9F4',
  glassEdge: '#DCD6C8',
  glassHighlight: '#FBF9F4',
  glassShadow: null,
  error: '#B3261E',
  sky: { afterFajr: '#FBF9F4', midday: '#FBF9F4', maghrib: '#FBF9F4', night: '#FBF9F4' },
  card: '#FBF9F4',
  cardBorder: '#DCD6C8',
  sheet: '#FBF9F4',
  gold: '#0F7A55',
  goldText: '#0F7A55',
  goldBadge: '#DCD6C8',
  goldFaint: '#DCD6C8',
  track: '#DCD6C8',
  tabActive: '#0F7A55',
  tabActiveInk: '#FFFFFF',
  chipOn: '#0F7A55',
  teal: '#0F7A55',
  tealGraphic: '#0F7A55',
  tealInk: '#0F7A55',
  tealDeep: '#13241C',
  tealOutline: '#4A5A52',
  flame: '#0F7A55',
  flameText: '#0F7A55',
  washes: {
    practice: ['#F5F2EA', '#F5F2EA'],
    banner: ['#FBF9F4', '#FBF9F4'],
    progress: ['#0F7A55', '#0F7A55'],
    reflect: ['#FBF9F4', '#FBF9F4'],
  },
};

const paperDark: FullBase = {
  family: 'paper',
  dark: true,
  bg: '#0F1714',
  ink: '#E9E4D8',
  soft: '#A3ADA6',
  muted: '#A3ADA6',
  accent: '#4FBF92',
  buttonFill: '#4FBF92',
  buttonInk: '#0F1714',
  stream2: '#4FBF92',
  stream3: '#C9A0DC',
  ringTrack: '#2A3630',
  glassTop: '#16211C',
  glassBottom: '#16211C',
  glassEdge: '#2A3630',
  glassHighlight: '#16211C',
  glassShadow: null,
  error: '#F28B82',
  sky: { afterFajr: '#16211C', midday: '#16211C', maghrib: '#16211C', night: '#16211C' },
  card: '#16211C',
  cardBorder: '#2A3630',
  sheet: '#16211C',
  gold: '#4FBF92',
  goldText: '#4FBF92',
  goldBadge: '#2A3630',
  goldFaint: '#2A3630',
  track: '#2A3630',
  tabActive: '#4FBF92',
  tabActiveInk: '#0F1714',
  chipOn: '#4FBF92',
  teal: '#4FBF92',
  tealGraphic: '#4FBF92',
  tealInk: '#4FBF92',
  tealDeep: '#E9E4D8',
  tealOutline: '#A3ADA6',
  flame: '#4FBF92',
  flameText: '#4FBF92',
  washes: {
    practice: ['#0F1714', '#0F1714'],
    banner: ['#16211C', '#16211C'],
    progress: ['#4FBF92', '#4FBF92'],
    reflect: ['#16211C', '#16211C'],
  },
};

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
};

const isFull = (base: Base | FullBase): base is FullBase => 'washes' in base;

const cache = new Map<string, Jariya>();

export function palette(family: Family, dark: boolean, highContrast = false): Jariya {
  const key = `${family}:${dark}:${highContrast}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const base = dark ? bases[family].dark : bases[family].light;
  const outline = base.muted;
  const surface = blend(base.glassTop, base.bg);
  const full: FullBase = isFull(base) ? base : { ...base, ...extrasFrom(base, surface, outline) };
  const built: Jariya = highContrast
    ? {
        ...full,
        highContrast,
        muted: base.soft,
        outline: base.ink,
        cardBorder: withAlpha(base.ink, dark ? 0.48 : 0.32),
        glassEdge: withAlpha(base.ink, dark ? 0.38 : 0.26),
        ringTrack: withAlpha(base.ink, dark ? 0.3 : 0.2),
        surface,
      }
    : { ...full, highContrast, outline, surface };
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

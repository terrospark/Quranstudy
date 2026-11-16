import { blend, withAlpha } from './contrast';

export type Family = 'noor' | 'nightGold' | 'sand';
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
  sand: string;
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
  | 'sand'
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

const sandLight: FullBase = {
  family: 'sand',
  dark: false,
  bg: '#FCFBF9',
  ink: '#48380F',
  soft: '#695218',
  muted: '#6F5F3A',
  accent: '#8A6510',
  buttonFill: '#4D2801',
  buttonInk: '#FFFCF6',
  stream2: '#0A7F84',
  stream3: '#7A4E9A',
  ringTrack: '#EBE2D5',
  glassTop: 'rgba(255,255,255,0.95)',
  glassBottom: 'rgba(255,255,255,0.7)',
  glassEdge: '#E8E3DA',
  glassHighlight: '#FFFFFF',
  glassShadow: { color: 'rgba(72,56,15,0.08)', blur: 26, y: 8 },
  error: '#B3261E',
  sky: { afterFajr: '#FBF7EE', midday: '#FAF8F3', maghrib: '#FBF3EA', night: '#F6F3F1' },
  card: '#FFFFFF',
  cardBorder: '#E8E3DA',
  sheet: '#F9F5EF',
  gold: '#A97E19',
  goldText: '#8A6510',
  goldBadge: '#D9BE7E',
  goldFaint: '#ECDEBE',
  sand: '#EBE2D5',
  tabActive: '#EBDDBD',
  tabActiveInk: '#48380F',
  chipOn: '#694F12',
  teal: '#0A7F84',
  tealGraphic: '#099BA0',
  tealInk: '#12695E',
  tealDeep: '#093A2F',
  tealOutline: '#BAE4DF',
  flame: '#F8A903',
  flameText: '#8F5A00',
  washes: {
    practice: ['#FBFAF8', '#D8EEED', '#85CFD1'],
    banner: ['#D3CFEA', '#F6DCCB', '#FEF9E8', '#DAD3E7'],
    progress: ['#0DABB1', '#2CB295', '#48B87D'],
    reflect: ['#CFEEE2', '#FEFDF3'],
  },
};

const sandDark: FullBase = {
  family: 'sand',
  dark: true,
  bg: '#14110B',
  ink: '#F3E9D2',
  soft: '#D8C9A3',
  muted: '#B6A57C',
  accent: '#E3BE5E',
  buttonFill: '#E3BE5E',
  buttonInk: '#14110B',
  stream2: '#3CC4C9',
  stream3: '#C9A0DC',
  ringTrack: '#2C2618',
  glassEdge: '#302A1D',
  ...darkGlass,
  sky: { afterFajr: '#1A1710', midday: '#17140E', maghrib: '#1D160E', night: '#121019' },
  card: '#1E1A12',
  cardBorder: '#302A1D',
  sheet: '#1A160E',
  gold: '#C9A140',
  goldText: '#E3BE5E',
  goldBadge: '#6B5422',
  goldFaint: '#2E2717',
  sand: '#2C2618',
  // Dark enough that its goldText ring is 3:1 on it (and on the pill); light ink sits on it.
  tabActive: '#5C4A22',
  tabActiveInk: '#F3E9D2',
  chipOn: '#94700F',
  teal: '#3CC4C9',
  tealGraphic: '#2FB3B8',
  tealInk: '#7EDAD6',
  tealDeep: '#BFEDEA',
  tealOutline: '#1F5557',
  flame: '#F8A903',
  flameText: '#F5B43C',
  washes: {
    practice: ['#14110B', '#0C2C2E', '#0F4A4D'],
    banner: ['#221E30', '#2C2019', '#231D11', '#261F2F'],
    progress: ['#0DABB1', '#2CB295', '#48B87D'],
    reflect: ['#0F2A22', '#1A170E'],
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
    sand: base.ringTrack,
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
  sand: { light: sandLight, dark: sandDark },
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

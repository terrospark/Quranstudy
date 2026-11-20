import { blend, withAlpha } from './contrast';

export type Family = 'limestone' | 'night' | 'madinahNight' | 'paper' | 'noor' | 'nightGold';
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
  page: string;
  ink: string;
  quiet: string;
  soft: string;
  muted: string;
  accent: string;
  madinah: string;
  illumination: string;
  hairline: string;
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
  glassTop: 'rgba(255,255,255,0.08)',
  glassBottom: 'rgba(255,255,255,0.02)',
  glassHighlight: 'rgba(255,255,255,0.10)',
  glassShadow: null,
  error: '#F28B82',
};

const lightGlass = {
  glassTop: 'rgba(255,255,255,0.92)',
  glassBottom: 'rgba(255,255,255,0.60)',
  glassHighlight: '#FFFFFF',
  error: '#B3261E',
};

// 1. Limestone (Light) - cool stone grey app, warm paper for the Mushaf
const limestoneLight: FullBase = {
  family: 'limestone',
  dark: false,
  bg: '#ECEEEA',
  page: '#FAF6EC',
  ink: '#1A1D1B',
  quiet: '#484F4B',
  soft: '#484F4B',
  muted: '#484F4B',
  madinah: '#1F5A4A',
  accent: '#1F5A4A',
  illumination: '#8A6A26',
  hairline: '#D3D7D1',
  buttonFill: '#1F5A4A',
  buttonInk: '#FAF6EC',
  ringTrack: 'rgba(31,90,74,0.12)',
  glassEdge: '#D3D7D1',
  glassShadow: { color: 'rgba(26,29,27,0.08)', blur: 26, y: 8 },
  ...lightGlass,
  sky: { afterFajr: '#FAF6EC', midday: '#ECEEEA', maghrib: '#FAF6EC', night: '#ECEEEA' },
  card: '#FAF6EC',
  cardBorder: '#D3D7D1',
  sheet: '#FAF6EC',
  gold: '#8A6A26',
  goldText: '#8A6A26',
  goldBadge: 'rgba(138,106,38,0.25)',
  goldFaint: 'rgba(138,106,38,0.12)',
  track: '#D3D7D1',
  tabActive: '#1F5A4A',
  tabActiveInk: '#FAF6EC',
  chipOn: '#1F5A4A',
  teal: '#1F5A4A',
  tealGraphic: '#1F5A4A',
  tealInk: '#1F5A4A',
  tealDeep: '#1A1D1B',
  tealOutline: '#484F4B',
  flame: '#1F5A4A',
  flameText: '#1F5A4A',
  stream2: '#1F5A4A',
  stream3: '#8A6A26',
  washes: {
    practice: ['#ECEEEA', '#FAF6EC'],
    banner: ['#FAF6EC', '#ECEEEA'],
    progress: ['#1F5A4A', '#1F5A4A'],
    reflect: ['#FAF6EC', '#FAF6EC'],
  },
};

// 2. Night (Neutral Dark) - deep slate
const nightDark: FullBase = {
  family: 'night',
  dark: true,
  bg: '#101312',
  page: '#171A19',
  ink: '#EDE9E1',
  quiet: '#A7ADA9',
  soft: '#A7ADA9',
  muted: '#A7ADA9',
  madinah: '#7FBFA8',
  accent: '#7FBFA8',
  illumination: '#D4B26A',
  hairline: '#262B29',
  buttonFill: '#7FBFA8',
  buttonInk: '#101312',
  ringTrack: 'rgba(255,255,255,0.10)',
  glassEdge: '#262B29',
  ...darkGlass,
  sky: { afterFajr: '#171A19', midday: '#101312', maghrib: '#171A19', night: '#101312' },
  card: '#171A19',
  cardBorder: '#262B29',
  sheet: '#171A19',
  gold: '#D4B26A',
  goldText: '#D4B26A',
  goldBadge: 'rgba(212,178,106,0.30)',
  goldFaint: 'rgba(212,178,106,0.15)',
  track: '#262B29',
  tabActive: '#7FBFA8',
  tabActiveInk: '#101312',
  chipOn: '#7FBFA8',
  teal: '#7FBFA8',
  tealGraphic: '#7FBFA8',
  tealInk: '#7FBFA8',
  tealDeep: '#EDE9E1',
  tealOutline: '#A7ADA9',
  flame: '#7FBFA8',
  flameText: '#7FBFA8',
  stream2: '#7FBFA8',
  stream3: '#D4B26A',
  washes: {
    practice: ['#101312', '#171A19'],
    banner: ['#171A19', '#101312'],
    progress: ['#7FBFA8', '#7FBFA8'],
    reflect: ['#171A19', '#171A19'],
  },
};

// 3. Madinah Night (Green Dark) ⭐ The Signature Theme
const madinahNightDark: FullBase = {
  family: 'madinahNight',
  dark: true,
  bg: '#0B1A15',
  page: '#10241D',
  ink: '#EFE7D2',
  quiet: '#A9B8AE',
  soft: '#A9B8AE',
  muted: '#A9B8AE',
  madinah: '#5FC79F',
  accent: '#5FC79F',
  illumination: '#E2BC62',
  hairline: '#1C3A30',
  buttonFill: '#5FC79F',
  buttonInk: '#0B1A15',
  ringTrack: 'rgba(95,199,159,0.15)',
  glassEdge: '#1C3A30',
  ...darkGlass,
  sky: { afterFajr: '#10241D', midday: '#0B1A15', maghrib: '#10241D', night: '#0B1A15' },
  card: '#10241D',
  cardBorder: '#1C3A30',
  sheet: '#10241D',
  gold: '#E2BC62',
  goldText: '#E2BC62',
  goldBadge: 'rgba(226,188,98,0.30)',
  goldFaint: 'rgba(226,188,98,0.15)',
  track: '#1C3A30',
  tabActive: '#5FC79F',
  tabActiveInk: '#0B1A15',
  chipOn: '#5FC79F',
  teal: '#5FC79F',
  tealGraphic: '#5FC79F',
  tealInk: '#5FC79F',
  tealDeep: '#EFE7D2',
  tealOutline: '#A9B8AE',
  flame: '#5FC79F',
  flameText: '#5FC79F',
  stream2: '#5FC79F',
  stream3: '#E2BC62',
  washes: {
    practice: ['#0B1A15', '#10241D'],
    banner: ['#10241D', '#0B1A15'],
    progress: ['#5FC79F', '#5FC79F'],
    reflect: ['#10241D', '#10241D'],
  },
};

const bases: Record<Family, { light: FullBase; dark: FullBase }> = {
  limestone: { light: limestoneLight, dark: nightDark },
  night: { light: limestoneLight, dark: nightDark },
  madinahNight: { light: limestoneLight, dark: madinahNightDark },
  // Backward compatibility aliases:
  paper: { light: limestoneLight, dark: nightDark },
  noor: { light: limestoneLight, dark: nightDark },
  nightGold: { light: limestoneLight, dark: madinahNightDark },
};

const cache = new Map<string, Jariya>();

export function palette(family: Family, dark: boolean, highContrast = false): Jariya {
  const key = `${family}:${dark}:${highContrast}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const resolvedFamily = bases[family] ? family : 'madinahNight';
  const base = dark ? bases[resolvedFamily].dark : bases[resolvedFamily].light;
  const outline = highContrast ? (dark ? '#FFFFFF' : '#000000') : base.muted;
  const surface = blend(base.glassTop, base.bg);

  const built: Jariya = highContrast
    ? {
        ...base,
        highContrast: true,
        bg: dark ? '#000000' : '#FFFFFF',
        page: dark ? '#000000' : '#FFFFFF',
        ink: dark ? '#FFFFFF' : '#000000',
        quiet: dark ? '#E6E6E6' : '#1A1A1A',
        soft: dark ? '#E6E6E6' : '#1A1A1A',
        muted: dark ? '#E6E6E6' : '#1A1A1A',
        madinah: dark ? '#8FFFD0' : '#004D3A',
        accent: dark ? '#8FFFD0' : '#004D3A',
        illumination: dark ? '#FFD670' : '#5C4300',
        hairline: dark ? '#FFFFFF' : '#000000',
        buttonFill: dark ? '#8FFFD0' : '#004D3A',
        buttonInk: dark ? '#000000' : '#FFFFFF',
        outline: dark ? '#FFFFFF' : '#000000',
        card: dark ? '#000000' : '#FFFFFF',
        cardBorder: dark ? '#FFFFFF' : '#000000',
        sheet: dark ? '#000000' : '#FFFFFF',
        track: dark ? '#FFFFFF' : '#000000',
        surface: dark ? '#000000' : '#FFFFFF',
      }
    : {
        ...base,
        highContrast: false,
        outline,
        surface,
      };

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

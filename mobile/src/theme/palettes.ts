import { blend } from './contrast';

export type Family = 'noor' | 'nightGold';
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
}

type Base = Omit<Jariya, 'outline' | 'surface'>;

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

const cache = new Map<string, Jariya>();

export function palette(family: Family, dark: boolean): Jariya {
  const key = `${family}:${dark}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const base =
    family === 'noor' ? (dark ? noorDark : noorLight) : dark ? goldDark : goldLight;
  const built: Jariya = { ...base, outline: base.muted, surface: blend(base.glassTop, base.bg) };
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

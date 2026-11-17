import type { PrayerName } from './times';

export type PrayerGradientId = 'default' | 'dawn' | 'ocean' | 'dusk' | 'forest' | 'rose' | 'midnight' | 'byPrayer';
export type GradientPoint = { x: number; y: number };

export type PrayerGradient = {
  id: Exclude<PrayerGradientId, 'default' | 'byPrayer'> | 'byPrayer';
  name: string;
  colors: readonly [string, string, ...string[]];
  startPoint: GradientPoint;
  endPoint: GradientPoint;
  ink: string;
  muted: string;
  soft: string;
  activeSurface: string;
};

type GradientDefinition = Omit<PrayerGradient, 'id'>;

const diagonal = { startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } } as const;
const vertical = { startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } } as const;

const lightText = {
  ink: '#101820',
  muted: '#17232D',
  soft: '#24343E',
  activeSurface: 'rgba(255,255,255,0.48)',
} as const;
const darkText = {
  ink: '#FFFFFF',
  muted: '#F1F5F9',
  soft: '#DEE8F1',
  activeSurface: 'rgba(255,255,255,0.18)',
} as const;

const dawn: GradientDefinition = {
  name: 'Dawn',
  colors: ['#FFE8C7', '#F7C3B5', '#EFA4B2'],
  ...diagonal,
  ...lightText,
};
const sky: GradientDefinition = {
  name: 'Bright sky',
  colors: ['#DDF4FF', '#B7E4F5', '#8BC9E9'],
  ...vertical,
  ...lightText,
};
const gold: GradientDefinition = {
  name: 'Golden hour',
  colors: ['#FFF1B8', '#F9DA82', '#EBC175'],
  ...diagonal,
  ...lightText,
};
const sunset: GradientDefinition = {
  name: 'Sunset',
  colors: ['#FFE2CA', '#F9B49B', '#DF8992'],
  ...diagonal,
  ...lightText,
};
const night: GradientDefinition = {
  name: 'Night',
  colors: ['#202B4A', '#2D4164', '#3A5574'],
  ...vertical,
  ...darkText,
};

export const PRAYER_GRADIENTS: readonly PrayerGradient[] = [
  {
    ...dawn,
    id: 'byPrayer',
    name: 'Follow the prayer',
  },
  { ...dawn, id: 'dawn' },
  {
    id: 'ocean',
    name: 'Ocean',
    colors: ['#D8F3F0', '#A7DFE0', '#85BEDB'],
    ...vertical,
    ...lightText,
  },
  {
    id: 'dusk',
    name: 'Dusk',
    colors: ['#FFE8B9', '#FAC38F', '#EE947D'],
    ...diagonal,
    ...lightText,
  },
  {
    id: 'forest',
    name: 'Forest',
    colors: ['#EAF1CD', '#C4DDB6', '#91BDA4'],
    ...vertical,
    ...lightText,
  },
  {
    id: 'rose',
    name: 'Rose',
    colors: ['#FFE4E7', '#F5C1D0', '#DDA5BF'],
    ...diagonal,
    ...lightText,
  },
  { ...night, id: 'midnight', name: 'Midnight' },
];

export const PRAYER_GRADIENT_IDS: readonly PrayerGradientId[] = [
  'default',
  ...PRAYER_GRADIENTS.map(({ id }) => id),
];

const BY_PRAYER: Record<PrayerName, GradientDefinition> = {
  Fajr: dawn,
  Dhuhr: sky,
  Asr: gold,
  Maghrib: sunset,
  Isha: night,
};

export function prayerGradient(
  id: PrayerGradientId,
  currentPrayer?: PrayerName | null,
): PrayerGradient | null {
  if (id === 'default') return null;
  if (id === 'byPrayer') {
    const definition = BY_PRAYER[currentPrayer ?? 'Fajr'];
    return { id, ...definition };
  }
  const preset = PRAYER_GRADIENTS.find((gradient) => gradient.id === id);
  return preset ?? null;
}

export function gradientShapeStyle(gradient: PrayerGradient) {
  return {
    type: 'linearGradient' as const,
    colors: [...gradient.colors],
    startPoint: gradient.startPoint,
    endPoint: gradient.endPoint,
  };
}

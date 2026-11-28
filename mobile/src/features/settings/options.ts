import type { Appearance, Family } from '../../theme/palettes';

export const FAMILIES: readonly { value: Family; label: string }[] = [
  { value: 'lapis', label: 'Lapis' },
  { value: 'pearl', label: 'Pearl & Obsidian' },
  { value: 'aurora', label: 'Aurora' },
  { value: 'desertSand', label: 'Desert Sand' },
  { value: 'arcticPearl', label: 'Arctic Pearl' },
  { value: 'solarEclipse', label: 'Solar Eclipse' },
  { value: 'noor', label: 'Noor' },
  { value: 'nightGold', label: 'Night & Gold' },
  { value: 'paper', label: 'Paper' },
];
export const APPEARANCES: readonly { value: Appearance; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

import type { Appearance, Family } from '../../theme/palettes';

export const FAMILIES: readonly { value: Family; label: string }[] = [
  { value: 'madinahNight', label: 'Madinah Night' },
  { value: 'limestone', label: 'Limestone' },
  { value: 'night', label: 'Night' },
];
export const APPEARANCES: readonly { value: Appearance; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

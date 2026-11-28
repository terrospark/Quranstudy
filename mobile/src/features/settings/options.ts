import { copy } from '../../copy';
import type { Appearance, Family } from '../../theme/palettes';
import type { GlassLevel } from '../../theme/settings';

export const FAMILIES: readonly { value: Family; label: string }[] = [
  { value: 'lapis', label: 'Lapis' },
  { value: 'pearl', label: 'Pearl & Obsidian' },
  { value: 'aurora', label: 'Aurora' },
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

/** Glass levels with their labels, read at call time so they follow the app language. */
export function glassOptions(): readonly { value: GlassLevel; label: string }[] {
  return [
    { value: 'minimal', label: copy.settingsGlassMinimal },
    { value: 'balanced', label: copy.settingsGlassBalanced },
    { value: 'immersive', label: copy.settingsGlassImmersive },
  ];
}

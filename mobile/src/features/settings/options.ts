import type { Trim } from '../../theme/dye';
import { copy } from '../../copy';
import type { Appearance, Family } from '../../theme/palettes';
import type { GlassLevel } from '../../theme/settings';

/** Labels are getters so they follow the app language at read time. */
export const FAMILIES: readonly { value: Family; label: string }[] = [
  { value: 'lapis', get label() { return copy.themeLapis; } },
  { value: 'pearl', get label() { return copy.themePearl; } },
  { value: 'aurora', get label() { return copy.themeAurora; } },
  { value: 'solarEclipse', get label() { return copy.themeSolarEclipse; } },
  { value: 'noor', get label() { return copy.themeNoor; } },
  { value: 'nightGold', get label() { return copy.themeNightGold; } },
  { value: 'paper', get label() { return copy.themePaper; } },
];
export const APPEARANCES: readonly { value: Appearance; label: string }[] = [
  { value: 'system', get label() { return copy.appearanceSystem; } },
  { value: 'light', get label() { return copy.appearanceLight; } },
  { value: 'dark', get label() { return copy.appearanceDark; } },
];

/** Glass levels with their labels, read at call time so they follow the app language. */
export function glassOptions(): readonly { value: GlassLevel; label: string }[] {
  return [
    { value: 'minimal', label: copy.settingsGlassMinimal },
    { value: 'balanced', label: copy.settingsGlassBalanced },
    { value: 'immersive', label: copy.settingsGlassImmersive },
  ];
}

/** The ornament laid over the colour: streak, stars and the lettering on the Hisnul Muslim cover. */
export const trimOptions = (): { value: Trim; label: string }[] => [
  { value: 'gold', label: copy.ornamentGold },
  { value: 'silver', label: copy.ornamentSilver },
  { value: 'same', label: copy.ornamentSame },
];

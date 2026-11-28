import { copy } from '../../copy';
import { ACCENTS, type AccentId } from '../../theme/accents';
import type { Look } from '../../theme/settings';

export type PresetId = 'minimal' | 'classic' | 'midnight' | 'immersive' | 'focus';

/** The brief's five ready-made looks. Each sets every choice on the Customise screen. */
export const PRESETS: Record<PresetId, Look> = {
  minimal: { family: 'pearl', appearance: 'light', glass: 'minimal', accent: null, haptics: true, showStats: false },
  classic: { family: 'paper', appearance: 'light', glass: 'balanced', accent: null, haptics: true, showStats: true },
  midnight: { family: 'pearl', appearance: 'dark', glass: 'balanced', accent: 'champagne', haptics: true, showStats: true },
  immersive: { family: 'aurora', appearance: 'dark', glass: 'immersive', accent: 'lavender', haptics: true, showStats: true },
  focus: { family: 'paper', appearance: 'system', glass: 'minimal', accent: null, haptics: false, showStats: false },
};

export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];

/** Labels read at call time so they follow the app language. */
export function presetLabel(id: PresetId): { name: string; hint: string } {
  switch (id) {
    case 'minimal':
      return { name: copy.presetMinimal, hint: copy.presetMinimalHint };
    case 'classic':
      return { name: copy.presetClassic, hint: copy.presetClassicHint };
    case 'midnight':
      return { name: copy.presetMidnight, hint: copy.presetMidnightHint };
    case 'immersive':
      return { name: copy.presetImmersive, hint: copy.presetImmersiveHint };
    case 'focus':
      return { name: copy.presetFocus, hint: copy.presetFocusHint };
  }
}

/** The preset the look matches exactly, if any. */
export function presetOf(look: Look): PresetId | null {
  return PRESET_IDS.find((id) => (Object.keys(look) as (keyof Look)[]).every((k) => PRESETS[id][k] === look[k])) ?? null;
}

export const sameLook = (a: Look, b: Look) => (Object.keys(a) as (keyof Look)[]).every((k) => a[k] === b[k]);

export function accentLabel(id: AccentId | null): string {
  switch (id) {
    case null:
      return copy.accentTheme;
    case 'champagne':
      return copy.accentChampagne;
    case 'roseGold':
      return copy.accentRoseGold;
    case 'copper':
      return copy.accentCopper;
    case 'amber':
      return copy.accentAmber;
    case 'garnet':
      return copy.accentGarnet;
    case 'plum':
      return copy.accentPlum;
    case 'lavender':
      return copy.accentLavender;
    case 'silver':
      return copy.accentSilver;
  }
}

export const ACCENT_CHOICES: readonly (AccentId | null)[] = [null, ...ACCENTS.map((a) => a.id)];

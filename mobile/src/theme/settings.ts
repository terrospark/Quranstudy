import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { accentHex, type AccentId } from './accents';
import { isTrim, type Trim } from './dye';
import type { Appearance, Family } from './palettes';

/** How much frosted glass and decoration the app shows. Minimal is the old Reduce glass. */
export type GlassLevel = 'minimal' | 'balanced' | 'immersive';
export const GLASS_LEVELS: readonly GlassLevel[] = ['minimal', 'balanced', 'immersive'];
const isGlassLevel = (value: unknown): value is GlassLevel => GLASS_LEVELS.includes(value as GlassLevel);

const isAppearance = (value: unknown): value is Appearance => value === 'system' || value === 'light' || value === 'dark';

/** A colour as #RRGGBB in capitals, or null for anything else. */
export const asColour = (value: unknown): string | null =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : null;

/** Every choice on the Customise screen: what the preview draws and Apply saves. */
export interface Look {
  family: Family;
  appearance: Appearance;
  glass: GlassLevel;
  /** The Learner's own colour, which makes the whole theme, or null for the ready-made one. */
  colour: string | null;
  /** The ornament, or null for the theme's own. */
  trim: Trim | null;
  haptics: boolean;
  showStats: boolean;
}

export const lookOf = (s: Look): Look => ({
  family: s.family,
  appearance: s.appearance,
  glass: s.glass,
  colour: s.colour,
  trim: s.trim,
  haptics: s.haptics,
  showStats: s.showStats,
});

interface ThemeSettings {
  family: Family;
  appearance: Appearance;
  glass: GlassLevel;
  colour: string | null;
  trim: Trim | null;
  /** Kept in step with glass: true exactly when glass is minimal. */
  reduceGlass: boolean;
  haptics: boolean;
  /** Streaks and reading totals outside the Progress tab. Off for a quieter app. */
  showStats: boolean;
  /** A ready-made theme: the Learner's own colour and ornament give way to it. */
  setFamily: (family: Family) => void;
  setAppearance: (appearance: Appearance) => void;
  setGlass: (glass: GlassLevel) => void;
  setColour: (colour: string | null) => void;
  setTrim: (trim: Trim | null) => void;
  /** Several appearance choices at once: the Customise screen's Apply. */
  applyLook: (look: Partial<Look>) => void;
  setReduceGlass: (reduceGlass: boolean) => void;
  setHaptics: (haptics: boolean) => void;
  setShowStats: (showStats: boolean) => void;
}

export const VALID_FAMILIES: readonly Family[] = [
  'lapis',
  'pearl',
  'aurora',
  'solarEclipse',
  'noor',
  'nightGold',
  'paper',
] as const;

const DEFAULT_FAMILY: Family = 'lapis';
const isFamily = (value: unknown): value is Family => VALID_FAMILIES.includes(value as Family);

/**
 * Version 4 makes Lapis the default. A saved Paper (the old default) moves to Lapis once;
 * Noor and Night & Gold are kept; anything unknown or missing loads as Lapis.
 */
export function migrateTheme(state: unknown, version: number) {
  const stored = state && typeof state === 'object' ? (state as { family?: unknown }) : {};
  if (version < 2) return { ...stored, family: DEFAULT_FAMILY };
  if (version < 4 && stored.family === 'paper') return { ...stored, family: DEFAULT_FAMILY };
  if (!isFamily(stored.family)) return { ...stored, family: DEFAULT_FAMILY };
  return state;
}

export const useThemeSettings = create<ThemeSettings>()(
  persist(
    (set) => ({
      family: DEFAULT_FAMILY,
      appearance: 'system',
      glass: 'balanced',
      colour: null,
      trim: null,
      reduceGlass: false,
      haptics: true,
      showStats: true,
      setFamily: (family) => set({ family: isFamily(family) ? family : DEFAULT_FAMILY, colour: null, trim: null }),
      setAppearance: (appearance) => set({ appearance }),
      setGlass: (glass) => {
        const level = isGlassLevel(glass) ? glass : 'balanced';
        set({ glass: level, reduceGlass: level === 'minimal' });
      },
      setColour: (colour) => set({ colour: asColour(colour) }),
      setTrim: (trim) => set({ trim: isTrim(trim) ? trim : null }),
      applyLook: (look) =>
        set((s) => {
          const next = { ...lookOf(s), ...look };
          const glass = isGlassLevel(next.glass) ? next.glass : 'balanced';
          return {
            family: isFamily(next.family) ? next.family : DEFAULT_FAMILY,
            appearance: isAppearance(next.appearance) ? next.appearance : 'system',
            glass,
            reduceGlass: glass === 'minimal',
            colour: asColour(next.colour),
            trim: isTrim(next.trim) ? next.trim : null,
            haptics: next.haptics,
            showStats: next.showStats,
          };
        }),
      setReduceGlass: (reduceGlass) => set({ reduceGlass, glass: reduceGlass ? 'minimal' : 'balanced' }),
      setHaptics: (haptics) => set({ haptics }),
      setShowStats: (showStats) => set({ showStats }),
    }),
    {
      name: 'jariya.theme',
      storage: createJSONStorage(() => AsyncStorage),
      version: 4,
      migrate: (state, version) => migrateTheme(state, version) as ThemeSettings,
      merge: (persisted, current) => {
        const { accent, ...saved } = (persisted ?? {}) as Partial<ThemeSettings> & { accent?: unknown };
        // Saved before any colour could be picked: an accent coloured the ornament too, so it keeps doing so.
        const old = saved.colour === undefined ? accentHex(accent as AccentId) : null;
        const family = isFamily(saved.family) ? saved.family : DEFAULT_FAMILY;
        // Saved before Glass had three levels: Reduce glass on reads as Minimal.
        const glass: GlassLevel = isGlassLevel(saved.glass) ? saved.glass : saved.reduceGlass ? 'minimal' : 'balanced';
        return {
          ...current,
          ...saved,
          appearance: isAppearance(saved.appearance) ? saved.appearance : current.appearance,
          family,
          glass,
          reduceGlass: glass === 'minimal',
          colour: old ?? asColour(saved.colour),
          trim: old ? 'same' : isTrim(saved.trim) ? saved.trim : null,
        };
      },
    },
  ),
);

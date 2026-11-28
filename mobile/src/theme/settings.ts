import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Appearance, Family } from './palettes';

/** How much frosted glass and decoration the app shows. Minimal is the old Reduce glass. */
export type GlassLevel = 'minimal' | 'balanced' | 'immersive';
export const GLASS_LEVELS: readonly GlassLevel[] = ['minimal', 'balanced', 'immersive'];
const isGlassLevel = (value: unknown): value is GlassLevel => GLASS_LEVELS.includes(value as GlassLevel);

interface ThemeSettings {
  family: Family;
  appearance: Appearance;
  glass: GlassLevel;
  /** Kept in step with glass: true exactly when glass is minimal. */
  reduceGlass: boolean;
  haptics: boolean;
  /** Streaks and reading totals outside the Progress tab. Off for a quieter app. */
  showStats: boolean;
  setFamily: (family: Family) => void;
  setAppearance: (appearance: Appearance) => void;
  setGlass: (glass: GlassLevel) => void;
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
      reduceGlass: false,
      haptics: true,
      showStats: true,
      setFamily: (family) => set({ family: isFamily(family) ? family : DEFAULT_FAMILY }),
      setAppearance: (appearance) => set({ appearance }),
      setGlass: (glass) => {
        const level = isGlassLevel(glass) ? glass : 'balanced';
        set({ glass: level, reduceGlass: level === 'minimal' });
      },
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
        const saved = (persisted ?? {}) as Partial<ThemeSettings>;
        const family = isFamily(saved.family) ? saved.family : DEFAULT_FAMILY;
        // Saved before Glass had three levels: Reduce glass on reads as Minimal.
        const glass: GlassLevel = isGlassLevel(saved.glass) ? saved.glass : saved.reduceGlass ? 'minimal' : 'balanced';
        return {
          ...current,
          ...saved,
          family,
          glass,
          reduceGlass: glass === 'minimal',
        };
      },
    },
  ),
);

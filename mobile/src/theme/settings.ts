import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Appearance, Family } from './palettes';

interface ThemeSettings {
  family: Family;
  appearance: Appearance;
  reduceGlass: boolean;
  haptics: boolean;
  /** Streaks and reading totals outside the Progress tab. Off for a quieter app. */
  showStats: boolean;
  setFamily: (family: Family) => void;
  setAppearance: (appearance: Appearance) => void;
  setReduceGlass: (reduceGlass: boolean) => void;
  setHaptics: (haptics: boolean) => void;
  setShowStats: (showStats: boolean) => void;
}

export const VALID_FAMILIES: readonly Family[] = [
  'lapis',
  'pearl',
  'aurora',
  'desertSand',
  'arcticPearl',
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
      reduceGlass: false,
      haptics: true,
      showStats: true,
      setFamily: (family) => set({ family: isFamily(family) ? family : DEFAULT_FAMILY }),
      setAppearance: (appearance) => set({ appearance }),
      setReduceGlass: (reduceGlass) => set({ reduceGlass }),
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
        return {
          ...current,
          ...saved,
          family,
        };
      },
    },
  ),
);

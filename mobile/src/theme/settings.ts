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

export const VALID_FAMILIES: readonly Family[] = ['noor', 'nightGold', 'paper'] as const;

/** Version 3 replaces the old Sand family with Paper while preserving alternate themes. */
export function migrateTheme(state: unknown, version: number) {
  const stored = state as { family?: string } | null;
  if (version < 2) return { ...(state as object), family: 'paper' as Family };
  if (stored?.family === 'sand' || (stored?.family && !VALID_FAMILIES.includes(stored.family as Family))) {
    return { ...(state as object), family: 'paper' as Family };
  }
  return state;
}

export const useThemeSettings = create<ThemeSettings>()(
  persist(
    (set) => ({
      family: 'paper',
      appearance: 'system',
      reduceGlass: false,
      haptics: true,
      showStats: true,
      setFamily: (family) => set({ family: VALID_FAMILIES.includes(family) ? family : 'paper' }),
      setAppearance: (appearance) => set({ appearance }),
      setReduceGlass: (reduceGlass) => set({ reduceGlass }),
      setHaptics: (haptics) => set({ haptics }),
      setShowStats: (showStats) => set({ showStats }),
    }),
    {
      name: 'jariya.theme',
      storage: createJSONStorage(() => AsyncStorage),
      version: 3,
      migrate: (state, version) => migrateTheme(state, version) as ThemeSettings,
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<ThemeSettings>;
        const family = VALID_FAMILIES.includes(saved.family as Family) ? (saved.family as Family) : 'paper';
        return {
          ...current,
          ...saved,
          family,
        };
      },
    },
  ),
);

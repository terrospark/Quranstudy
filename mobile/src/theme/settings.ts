import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Appearance, Family } from './palettes';

interface ThemeSettings {
  family: Family;
  appearance: Appearance;
  reduceGlass: boolean;
  haptics: boolean;
  setFamily: (family: Family) => void;
  setAppearance: (appearance: Appearance) => void;
  setReduceGlass: (reduceGlass: boolean) => void;
  setHaptics: (haptics: boolean) => void;
}

/** Version 3 replaces the old Sand family with Paper while preserving alternate themes. */
export function migrateTheme(state: unknown, version: number) {
  const stored = state as { family?: string } | null;
  if (version < 2) return { ...(state as object), family: 'paper' as Family };
  if (stored?.family === 'sand') return { ...(state as object), family: 'paper' as Family };
  return state;
}

export const useThemeSettings = create<ThemeSettings>()(
  persist(
    (set) => ({
      family: 'paper',
      appearance: 'system',
      reduceGlass: false,
      haptics: true,
      setFamily: (family) => set({ family }),
      setAppearance: (appearance) => set({ appearance }),
      setReduceGlass: (reduceGlass) => set({ reduceGlass }),
      setHaptics: (haptics) => set({ haptics }),
    }),
    {
      name: 'jariya.theme',
      storage: createJSONStorage(() => AsyncStorage),
      version: 3,
      migrate: (state, version) => migrateTheme(state, version) as ThemeSettings,
    },
  ),
);

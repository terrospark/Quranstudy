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

/** Version 2 made Sand the default: a theme stored before it moves to Sand once. */
export function migrateTheme(state: unknown, version: number) {
  return version < 2 ? { ...(state as object), family: 'sand' as Family } : state;
}

export const useThemeSettings = create<ThemeSettings>()(
  persist(
    (set) => ({
      family: 'sand',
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
      version: 2,
      migrate: (state, version) => migrateTheme(state, version) as ThemeSettings,
    },
  ),
);

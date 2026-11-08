import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Appearance, Family } from './palettes';

interface ThemeSettings {
  family: Family;
  appearance: Appearance;
  reduceGlass: boolean;
  setFamily: (family: Family) => void;
  setAppearance: (appearance: Appearance) => void;
  setReduceGlass: (reduceGlass: boolean) => void;
}

export const useThemeSettings = create<ThemeSettings>()(
  persist(
    (set) => ({
      family: 'noor',
      appearance: 'system',
      reduceGlass: false,
      setFamily: (family) => set({ family }),
      setAppearance: (appearance) => set({ appearance }),
      setReduceGlass: (reduceGlass) => set({ reduceGlass }),
    }),
    { name: 'jariya.theme', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

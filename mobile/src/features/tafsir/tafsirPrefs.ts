import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type TafsirSpacing = 'compact' | 'roomy';
export type TafsirTypeface = 'sans' | 'serif';

/** Body sizes of the tafsir, in points: Small, Standard, Large, Largest. */
export const TAFSIR_SIZES = [15, 17, 19, 22] as const;
/** The size the saved multiplier is measured against. */
export const TAFSIR_BASE_SIZE = 17;
/** How many "where I stopped" places are kept. */
const MAX_PLACES = 60;

/** The step of TAFSIR_SIZES nearest a saved size multiplier. */
export function sizeStep(multiplier: number): number {
  const points = multiplier * TAFSIR_BASE_SIZE;
  let best = 0;
  TAFSIR_SIZES.forEach((size, index) => {
    if (Math.abs(size - points) < Math.abs(TAFSIR_SIZES[best]! - points)) best = index;
  });
  return best;
}

interface TafsirPrefs {
  spacing: TafsirSpacing;
  typeface: TafsirTypeface;
  /** The ayah stays in the phone header while reading. */
  pinned: boolean;
  /** The part last read, by book and ayah ("en_detailed|2:6"). */
  places: Record<string, number>;
  setSpacing: (spacing: TafsirSpacing) => void;
  setTypeface: (typeface: TafsirTypeface) => void;
  setPinned: (pinned: boolean) => void;
  /** Remembers the part; part 0 (the start) forgets the place. */
  setPlace: (id: string, part: number) => void;
}

export const TAFSIR_PREFS_DEFAULTS = { spacing: 'roomy', typeface: 'sans', pinned: true, places: {} } as const;

export const useTafsirPrefs = create<TafsirPrefs>()(
  persist(
    (set) => ({
      ...TAFSIR_PREFS_DEFAULTS,
      setSpacing: (spacing) => set({ spacing }),
      setTypeface: (typeface) => set({ typeface }),
      setPinned: (pinned) => set({ pinned }),
      setPlace: (id, part) =>
        set((state) => {
          const places = Object.fromEntries(Object.entries(state.places).filter(([key]) => key !== id));
          if (part > 0) places[id] = part;
          const keys = Object.keys(places);
          for (const key of keys.slice(0, Math.max(0, keys.length - MAX_PLACES))) delete places[key];
          return { places };
        }),
    }),
    {
      name: 'jariya.tafsir-prefs',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ spacing, typeface, pinned, places }) => ({ spacing, typeface, pinned, places }),
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<TafsirPrefs>;
        const places: Record<string, number> = {};
        if (s.places && typeof s.places === 'object') {
          for (const [key, part] of Object.entries(s.places)) if (Number.isInteger(part) && part > 0) places[key] = part;
        }
        return {
          ...current,
          spacing: s.spacing === 'compact' ? 'compact' : 'roomy',
          typeface: s.typeface === 'serif' ? 'serif' : 'sans',
          pinned: s.pinned !== false,
          places,
        };
      },
    },
  ),
);

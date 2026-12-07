import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** The marker colours. Names only; the page turns them into ink. */
export const MUSHAF_HIGHLIGHT_COLOURS = ['gold', 'emerald', 'rose', 'sky', 'violet'] as const;
export type MushafHighlightColour = (typeof MUSHAF_HIGHLIGHT_COLOURS)[number];

/** The marker inks, readable on both light and dark papers. */
export const MUSHAF_HIGHLIGHT_INK: Record<MushafHighlightColour, string> = {
  gold: '#D4A017',
  emerald: '#10A36B',
  rose: '#E0457B',
  sky: '#1E9BE0',
  violet: '#8B5CF6',
};

export type HighlightMap = Record<string, MushafHighlightColour>;

interface MushafHighlights {
  /** The colour new marks take. */
  colour: MushafHighlightColour;
  /** Word locations ("chapter:verse:position") to colour. */
  words: HighlightMap;
  /** Ayah keys ("chapter:verse") to colour. */
  ayahs: HighlightMap;
  setColour: (colour: MushafHighlightColour) => void;
  paint: (locations: readonly string[], colour?: MushafHighlightColour) => void;
  erase: (locations: readonly string[]) => void;
  toggleAyah: (verseKey: string) => void;
  /** Marks one ayah in a chosen colour, or clears its mark with `null`. */
  setAyahColour: (verseKey: string, colour: MushafHighlightColour | null) => void;
  recolourChapter: (chapter: number, colour: MushafHighlightColour) => void;
  clear: () => void;
}

const isColour = (value: unknown): value is MushafHighlightColour =>
  (MUSHAF_HIGHLIGHT_COLOURS as readonly unknown[]).includes(value);

/** Keeps only entries whose value is a known colour. */
function colourMap(value: unknown): HighlightMap {
  if (!value || typeof value !== 'object') return {};
  const result: HighlightMap = {};
  for (const [key, colour] of Object.entries(value as Record<string, unknown>)) {
    if (isColour(colour)) result[key] = colour;
  }
  return result;
}

export const useMushafHighlights = create<MushafHighlights>()(
  persist(
    (set) => ({
      colour: 'gold',
      words: {},
      ayahs: {},
      setColour: (colour) => set({ colour }),
      paint: (locations, colour) =>
        set((state) => {
          if (locations.length === 0) return state;
          const next = { ...state.words };
          for (const location of locations) next[location] = colour ?? state.colour;
          return { words: next };
        }),
      erase: (locations) =>
        set((state) => {
          if (locations.length === 0) return state;
          const next = { ...state.words };
          for (const location of locations) delete next[location];
          return { words: next };
        }),
      toggleAyah: (verseKey) =>
        set((state) => {
          const next = { ...state.ayahs };
          if (next[verseKey] === state.colour) delete next[verseKey];
          else next[verseKey] = state.colour;
          return { ayahs: next };
        }),
      setAyahColour: (verseKey, colour) =>
        set((state) => {
          if ((state.ayahs[verseKey] ?? null) === colour) return state;
          const next = { ...state.ayahs };
          if (colour) next[verseKey] = colour;
          else delete next[verseKey];
          return { ayahs: next };
        }),
      recolourChapter: (chapter, colour) =>
        set((state) => {
          const prefix = `${chapter}:`;
          let changed = false;
          const nextWords = { ...state.words };
          for (const key of Object.keys(nextWords)) {
            if (key.startsWith(prefix) && nextWords[key] !== colour) {
              nextWords[key] = colour;
              changed = true;
            }
          }
          const nextAyahs = { ...state.ayahs };
          for (const key of Object.keys(nextAyahs)) {
            if (key.startsWith(prefix) && nextAyahs[key] !== colour) {
              nextAyahs[key] = colour;
              changed = true;
            }
          }
          return changed ? { colour, words: nextWords, ayahs: nextAyahs } : { colour };
        }),
      clear: () => set({ words: {}, ayahs: {} }),
    }),
    {
      name: 'jariya.mushaf-highlights',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ colour: state.colour, words: state.words, ayahs: state.ayahs }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<MushafHighlights>;
        return {
          ...current,
          colour: isColour(saved.colour) ? saved.colour : current.colour,
          words: colourMap(saved.words),
          ayahs: colourMap(saved.ayahs),
        };
      },
    },
  ),
);

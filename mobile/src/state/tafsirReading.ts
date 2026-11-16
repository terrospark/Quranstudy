import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const TAFSIR_READING_STYLES = ['classic', 'paper', 'easy', 'night', 'highContrast'] as const;
export type TafsirReadingStyle = (typeof TAFSIR_READING_STYLES)[number];

interface TafsirReadingState {
  size: number;
  style: TafsirReadingStyle;
  showArabic: boolean;
  setSize: (size: number) => void;
  setStyle: (style: TafsirReadingStyle) => void;
  setShowArabic: (showArabic: boolean) => void;
}

const clampSize = (size: unknown) =>
  typeof size === 'number' && Number.isFinite(size) ? Math.round(Math.min(1.6, Math.max(0.85, size)) * 100) / 100 : 1;

const validStyle = (style: unknown): style is TafsirReadingStyle =>
  typeof style === 'string' && (TAFSIR_READING_STYLES as readonly string[]).includes(style);

export const useTafsirReading = create<TafsirReadingState>()(
  persist(
    (set) => ({
      size: 1,
      style: 'classic',
      showArabic: true,
      setSize: (size) => set({ size: clampSize(size) }),
      setStyle: (style) => set({ style }),
      setShowArabic: (showArabic) => set({ showArabic }),
    }),
    {
      name: 'jariya.tafsir-reading',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ size: state.size, style: state.style, showArabic: state.showArabic }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<TafsirReadingState>;
        return {
          ...current,
          size: clampSize(saved.size),
          style: validStyle(saved.style) ? saved.style : 'classic',
          showArabic: typeof saved.showArabic === 'boolean' ? saved.showArabic : true,
        };
      },
    },
  ),
);

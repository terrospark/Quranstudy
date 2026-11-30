import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { TAFSIR_LANGUAGES, type TafsirLanguage } from '../api/tafsir';
import { TAFSIR_READING_STYLES, type TafsirReadingStyle } from '../theme/readingStyles';
export { TAFSIR_READING_STYLES, type TafsirReadingStyle } from '../theme/readingStyles';

interface TafsirReadingState {
  size: number;
  style: TafsirReadingStyle;
  showArabic: boolean;
  language: TafsirLanguage;
  setSize: (size: number) => void;
  setStyle: (style: TafsirReadingStyle) => void;
  setShowArabic: (showArabic: boolean) => void;
  setLanguage: (language: TafsirLanguage) => void;
}

const clampSize = (size: unknown) =>
  typeof size === 'number' && Number.isFinite(size) ? Math.round(Math.min(1.6, Math.max(0.85, size)) * 100) / 100 : 1;

const validStyle = (style: unknown): style is TafsirReadingStyle =>
  typeof style === 'string' && (TAFSIR_READING_STYLES as readonly string[]).includes(style);
const validLanguage = (language: unknown): language is TafsirLanguage =>
  typeof language === 'string' && (TAFSIR_LANGUAGES as readonly string[]).includes(language);

export const useTafsirReading = create<TafsirReadingState>()(
  persist(
    (set) => ({
      size: 1,
      style: 'classic',
      showArabic: true,
      language: 'en',
      setSize: (size) => set({ size: clampSize(size) }),
      setStyle: (style) => set({ style }),
      setShowArabic: (showArabic) => set({ showArabic }),
      setLanguage: (language) => set({ language }),
    }),
    {
      name: 'jariya.tafsir-reading',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ size: state.size, style: state.style, showArabic: state.showArabic, language: state.language }),
      merge: mergeTafsirReading,
    },
  ),
);

export function mergeTafsirReading(persisted: unknown, current: TafsirReadingState): TafsirReadingState {
  const saved = (persisted ?? {}) as Partial<TafsirReadingState>;
  return {
    ...current,
    size: clampSize(saved.size),
    style: validStyle(saved.style) ? saved.style : 'classic',
    showArabic: typeof saved.showArabic === 'boolean' ? saved.showArabic : true,
    language: validLanguage(saved.language) ? saved.language : 'en',
  };
}

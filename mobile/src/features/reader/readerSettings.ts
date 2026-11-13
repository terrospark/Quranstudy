import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const FONT_SCALE_MIN = 0.85;
export const FONT_SCALE_MAX = 1.6;
export const FONT_SCALE_STEP = 0.1;

/** How the Arabic is written: the Uthmani script, or IndoPak (the South Asian style). */
export type Script = 'uthmani' | 'indopak';

interface ReaderSettings {
  fontScale: number;
  script: Script;
  showTranslation: boolean;
  reciterId: number;
  translationId: number;
  setFontScale: (scale: number) => void;
  setScript: (script: Script) => void;
  setShowTranslation: (show: boolean) => void;
  setReciter: (id: number) => void;
}

const clampScale = (s: number) =>
  Math.round(Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, s)) * 100) / 100;

export const useReaderSettings = create<ReaderSettings>()(
  persist(
    (set) => ({
      fontScale: 1,
      script: 'uthmani',
      showTranslation: true,
      reciterId: 7,
      translationId: 20,
      setFontScale: (scale) => set({ fontScale: clampScale(scale) }),
      setScript: (script) => set({ script }),
      setShowTranslation: (showTranslation) => set({ showTranslation }),
      setReciter: (reciterId) => set({ reciterId }),
    }),
    {
      name: 'jariya.reader',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ fontScale, script, showTranslation, reciterId, translationId }) => ({
        fontScale,
        script,
        showTranslation,
        reciterId,
        translationId,
      }),
    },
  ),
);

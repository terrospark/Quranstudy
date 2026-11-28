import AsyncStorage from '@react-native-async-storage/async-storage';
import { isPopularReciter } from './popularReciters';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ReciterId, ReciterKind, ReciterSource } from '../../api/types';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { MUSHAF_STYLES, type MushafStyleId } from './mushafStyles';
import { READER_TRANSLATIONS } from './translations';

export const FONT_SCALE_MIN = 0.85;
export const FONT_SCALE_MAX = 1.6;
export const FONT_SCALE_STEP = 0.1;
export const TRANSLATION_SCALE_MIN = 0.85;
export const TRANSLATION_SCALE_MAX = 1.5;
export const TRANSLATION_SCALE_STEP = 0.1;

/** How the Arabic is written and typeset in the reader. */
export type Script = 'uthmani' | 'naskh' | 'imlaei' | 'indopak';
export type ReaderLayout = 'wordByWord' | 'mushaf' | 'freeroam';
export type HighlightStyle = 'box' | 'glow';
/** Colours the glow highlight can take. 'accent' follows the page style. */
export const GLOW_COLOURS = ['accent', 'gold', 'emerald', 'sky', 'rose', 'violet'] as const;
export type GlowColour = (typeof GLOW_COLOURS)[number];

interface ReaderSettings {
  fontScale: number;
  script: Script;
  showTranslation: boolean;
  showWordMeanings: boolean;
  showTransliteration: boolean;
  showKnownWords: boolean;
  recallMode: boolean;
  pronounceOnTap: boolean;
  /** The learner has touched a word once, so the reader no longer explains what touching does. */
  threadHintSeen: boolean;
  tajweed: boolean;
  translationScale: number;
  readerStyle: TafsirReadingStyle;
  keepScreenOn: boolean;
  layout: ReaderLayout;
  highlightStyle: HighlightStyle;
  glowColour: GlowColour;
  reciterId: ReciterId;
  reciterKind: ReciterKind;
  reciterSource: ReciterSource;
  translationId: number;
  /** Which printed-mushaf colour scheme the Mushaf layout uses. */
  mushafStyle: MushafStyleId;
  setTranslationScale: (scale: number) => void;
  setFontScale: (scale: number) => void;
  setScript: (script: Script) => void;
  setShowTranslation: (show: boolean) => void;
  setShowWordMeanings: (show: boolean) => void;
  setShowTransliteration: (show: boolean) => void;
  setShowKnownWords: (show: boolean) => void;
  setRecallMode: (enabled: boolean) => void;
  setPronounceOnTap: (enabled: boolean) => void;
  setTajweed: (show: boolean) => void;
  setReaderStyle: (style: TafsirReadingStyle) => void;
  setKeepScreenOn: (keepScreenOn: boolean) => void;
  setLayout: (layout: ReaderLayout) => void;
  setHighlightStyle: (style: HighlightStyle) => void;
  setGlowColour: (colour: GlowColour) => void;
  setReciter: (id: ReciterId, kind?: ReciterKind, source?: ReciterSource) => void;
  setTranslation: (id: number) => void;
  setMushafStyle: (id: MushafStyleId) => void;
  resetVisualSettings: () => void;
}

export const READER_VISUAL_DEFAULTS = {
  fontScale: 1,
  translationScale: 1,
  script: 'uthmani' as Script,
  showTranslation: true,
  showWordMeanings: true,
  showTransliteration: false,
  showKnownWords: true,
  recallMode: false,
  pronounceOnTap: false,
  threadHintSeen: false,
  tajweed: false,
  readerStyle: 'classic' as TafsirReadingStyle,
  highlightStyle: 'box' as HighlightStyle,
  glowColour: 'accent' as GlowColour,
  mushafStyle: 'green' as MushafStyleId,
  keepScreenOn: false,
} as const;

export function hasCustomReaderVisualSettings(state: Pick<
  ReaderSettings,
  | 'fontScale'
  | 'translationScale'
  | 'script'
  | 'showTranslation'
  | 'showWordMeanings'
  | 'showTransliteration'
  | 'tajweed'
  | 'readerStyle'
  | 'highlightStyle'
  | 'glowColour'
  | 'mushafStyle'
  | 'keepScreenOn'
>): boolean {
  return (
    state.fontScale !== READER_VISUAL_DEFAULTS.fontScale ||
    state.translationScale !== READER_VISUAL_DEFAULTS.translationScale ||
    state.script !== READER_VISUAL_DEFAULTS.script ||
    state.showTranslation !== READER_VISUAL_DEFAULTS.showTranslation ||
    state.showWordMeanings !== READER_VISUAL_DEFAULTS.showWordMeanings ||
    state.showTransliteration !== READER_VISUAL_DEFAULTS.showTransliteration ||
    state.tajweed !== READER_VISUAL_DEFAULTS.tajweed ||
    state.readerStyle !== READER_VISUAL_DEFAULTS.readerStyle ||
    state.highlightStyle !== READER_VISUAL_DEFAULTS.highlightStyle ||
    state.glowColour !== READER_VISUAL_DEFAULTS.glowColour ||
    state.mushafStyle !== READER_VISUAL_DEFAULTS.mushafStyle ||
    state.keepScreenOn !== READER_VISUAL_DEFAULTS.keepScreenOn
  );
}

const clampScale = (s: number) =>
  Math.round(Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, s)) * 100) / 100;
const clampTranslationScale = (s: number) =>
  Math.round(Math.min(TRANSLATION_SCALE_MAX, Math.max(TRANSLATION_SCALE_MIN, s)) * 100) / 100;

/** The saved reciter, or Mishari al-Afasy when the saved one is no longer offered. */
function savedReciter(saved: Partial<ReaderSettings>): Pick<ReaderSettings, 'reciterId' | 'reciterKind' | 'reciterSource'> {
  const reciterKind: ReciterKind = saved.reciterKind === 'chapter' ? 'chapter' : 'ayah';
  const reciterSource: ReciterSource =
    saved.reciterSource === 'alquranCloud' || saved.reciterSource === 'mp3quran' ? saved.reciterSource : 'qf';
  const reciterId = saved.reciterId;
  if ((typeof reciterId === 'number' || typeof reciterId === 'string') && isPopularReciter(reciterId, reciterKind, reciterSource)) {
    return { reciterId, reciterKind, reciterSource };
  }
  return { reciterId: 7, reciterKind: 'ayah', reciterSource: 'qf' };
}

export function mergeReaderSettings(persisted: unknown, current: ReaderSettings): ReaderSettings {
  const saved = { ...((persisted ?? {}) as Partial<ReaderSettings> & Record<string, unknown>) };
  delete saved.edition;
  return {
    ...current,
    ...saved,
    script: ['uthmani', 'naskh', 'imlaei', 'indopak'].includes(saved.script ?? '') ? saved.script! : 'uthmani',
    translationId: READER_TRANSLATIONS.some((translation) => translation.id === saved.translationId)
      ? saved.translationId!
      : 20,
    showWordMeanings: typeof saved.showWordMeanings === 'boolean' ? saved.showWordMeanings : true,
    showTransliteration: typeof saved.showTransliteration === 'boolean' ? saved.showTransliteration : false,
    showKnownWords: typeof saved.showKnownWords === 'boolean' ? saved.showKnownWords : true,
    recallMode: typeof saved.recallMode === 'boolean' ? saved.recallMode : false,
    pronounceOnTap: typeof saved.pronounceOnTap === 'boolean' ? saved.pronounceOnTap : false,
    threadHintSeen: saved.threadHintSeen === true,
    tajweed: typeof saved.tajweed === 'boolean' ? saved.tajweed : false,
    translationScale: typeof saved.translationScale === 'number' ? clampTranslationScale(saved.translationScale) : 1,
    readerStyle: ['classic', 'paper', 'easy', 'night', 'highContrast'].includes(saved.readerStyle ?? '') ? saved.readerStyle! : 'classic',
    keepScreenOn: typeof saved.keepScreenOn === 'boolean' ? saved.keepScreenOn : false,
    // The Mushaf layout is a page-at-a-time book; a saved choice of it is honoured again.
    layout: ['wordByWord', 'mushaf', 'freeroam'].includes(saved.layout ?? '') ? saved.layout! : 'wordByWord',
    highlightStyle: ['box', 'glow'].includes(saved.highlightStyle ?? '') ? saved.highlightStyle! : 'box',
    glowColour: (GLOW_COLOURS as readonly string[]).includes(saved.glowColour ?? '') ? saved.glowColour! : 'accent',
    ...savedReciter(saved),
    mushafStyle: Object.prototype.hasOwnProperty.call(MUSHAF_STYLES, saved.mushafStyle ?? '') ? saved.mushafStyle! : 'green',
  };
}

export const useReaderSettings = create<ReaderSettings>()(
  persist(
    (set) => ({
      fontScale: 1,
      script: 'uthmani',
      showTranslation: true,
      showWordMeanings: true,
      showTransliteration: false,
      showKnownWords: true,
      recallMode: false,
      pronounceOnTap: false,
      threadHintSeen: false,
      tajweed: false,
      translationScale: 1,
      readerStyle: 'classic',
      keepScreenOn: false,
      layout: 'wordByWord',
      highlightStyle: 'box',
      glowColour: 'accent',
      reciterId: 7,
      reciterKind: 'ayah',
      reciterSource: 'qf',
      translationId: 20,
      mushafStyle: 'green',
      setFontScale: (scale) => set({ fontScale: clampScale(scale) }),
      setTranslationScale: (scale) => set({ translationScale: clampTranslationScale(scale) }),
      setScript: (script) => set({ script }),
      setShowTranslation: (showTranslation) => set({ showTranslation }),
      setShowWordMeanings: (showWordMeanings) => set({ showWordMeanings }),
      setShowTransliteration: (showTransliteration) => set({ showTransliteration }),
      setShowKnownWords: (showKnownWords) => set({ showKnownWords }),
      setRecallMode: (recallMode) => set({ recallMode }),
      setPronounceOnTap: (pronounceOnTap) => set({ pronounceOnTap }),
      setTajweed: (tajweed) => set({ tajweed }),
      setReaderStyle: (readerStyle) => set({ readerStyle }),
      setKeepScreenOn: (keepScreenOn) => set({ keepScreenOn }),
      setLayout: (layout) => set({ layout }),
      setHighlightStyle: (highlightStyle) => set({ highlightStyle }),
      setGlowColour: (glowColour) => set({ glowColour }),
      setReciter: (reciterId, reciterKind = 'ayah', reciterSource = 'qf') =>
        set({ reciterId, reciterKind, reciterSource }),
      setTranslation: (translationId) => set({ translationId }),
      setMushafStyle: (mushafStyle) => set({ mushafStyle }),
      resetVisualSettings: () => set({ ...READER_VISUAL_DEFAULTS }),
    }),
    {
      name: 'jariya.reader',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ fontScale, script, showTranslation, showWordMeanings, tajweed, translationScale, readerStyle, keepScreenOn, layout, highlightStyle, glowColour, reciterId, reciterKind, reciterSource, translationId, mushafStyle, threadHintSeen }) => ({
        fontScale,
        script,
        showTranslation,
        showWordMeanings,
        tajweed,
        translationScale,
        readerStyle,
        keepScreenOn,
        layout,
        highlightStyle,
        glowColour,
        reciterId,
        reciterKind,
        reciterSource,
        translationId,
        mushafStyle,
        threadHintSeen,
      }),
      merge: (persisted, current) => mergeReaderSettings(persisted, current),
    },
  ),
);

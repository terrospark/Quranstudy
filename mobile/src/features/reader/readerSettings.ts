import AsyncStorage from '@react-native-async-storage/async-storage';
import { isPopularReciter, currentReciterKey, reciterTiming } from './popularReciters';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ReciterId, ReciterKind, ReciterSource } from '../../api/types';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { MUSHAF_PAPER_IDS, type MushafPaperId } from './mushafStyles';
import { READER_TRANSLATIONS } from './translations';

export const FONT_SCALE_MIN = 0.85;
export const FONT_SCALE_MAX = 1.6;
export const FONT_SCALE_STEP = 0.1;
export const TRANSLATION_SCALE_MIN = 0.85;
export const TRANSLATION_SCALE_MAX = 1.5;
export const TRANSLATION_SCALE_STEP = 0.1;

/** How the Arabic is written and typeset in the reader. */
export type Script = 'uthmani' | 'naskh' | 'imlaei' | 'indopak';
/** Study (word by word) or the Mushaf. How the Mushaf moves is `MushafMotion`, not a layout. */
export type ReaderLayout = 'wordByWord' | 'mushaf';
/** How the Mushaf moves: one page at a time, or one long scroll (what used to be the Free roam layout). */
export type MushafMotion = 'pages' | 'scroll';
/** What the reader puts on screen: Study, the paged Mushaf, or the scrolling Mushaf. */
export type ReaderSurface = 'study' | 'pages' | 'scroll';

/** The one place that turns the saved layout and motion into the surface to mount. */
export function readerSurface(s: { layout: ReaderLayout; mushafMotion: MushafMotion }): ReaderSurface {
  if (s.layout !== 'mushaf') return 'study';
  return s.mushafMotion === 'scroll' ? 'scroll' : 'pages';
}
export type HighlightStyle = 'box' | 'glow';
/** Colours the glow highlight can take. 'accent' follows the page style. */
export const GLOW_COLOURS = ['accent', 'gold', 'emerald', 'sky', 'rose', 'violet'] as const;
export type GlowColour = (typeof GLOW_COLOURS)[number];

export type RecallHide = 'meaning' | 'arabic';
export type WordLine = 'meaning' | 'translit' | 'arabic';

/** What sits under each word. Meaning wins if an older save has both lines on. */
export function wordLineOf(s: { showWordMeanings: boolean; showTransliteration: boolean }): WordLine {
  if (s.showWordMeanings) return 'meaning';
  return s.showTransliteration ? 'translit' : 'arabic';
}

/** Study's show pill: the translation alone, transliteration too, or the Arabic with nothing under it. */
export type StudyShow = 'meaning' | 'translit' | 'arabic';
export const STUDY_SHOWS: readonly StudyShow[] = ['meaning', 'translit', 'arabic'];

/**
 * The show step the current switches add up to. Arabic means nothing under the words or the ayah; the dock's
 * Words toggle can still put the gloss back on its own, and the hint then says so (see `studyShowHint`).
 */
export function studyShowOf(s: { showTranslation: boolean; showTransliteration: boolean; showWordMeanings: boolean }): StudyShow {
  if (s.showTransliteration) return 'translit';
  if (s.showTranslation) return 'meaning';
  return 'arabic';
}

/** The switches one show step sets. Arabic clears the gloss too; leaving Arabic brings it back. */
export function studyShowSettings(
  show: StudyShow,
): { showTranslation: boolean; showTransliteration: boolean; showWordMeanings?: boolean } {
  if (show === 'arabic') return { showTranslation: false, showTransliteration: false, showWordMeanings: false };
  if (show === 'meaning') return { showTranslation: true, showTransliteration: false, showWordMeanings: true };
  return { showTranslation: true, showTransliteration: true };
}

export interface ReaderSettings {
  fontScale: number;
  script: Script;
  showTranslation: boolean;
  showWordMeanings: boolean;
  showTransliteration: boolean;
  showKnownWords: boolean;
  /** Opt-in off-by-default 4-level Fading Comprehension Lens in the Read tab (ADR 0008). */
  comprehensionLens: boolean;
  recallMode: boolean;
  /** What Recall covers until a word is tapped: its meaning, or the Arabic itself. */
  recallHide: RecallHide;
  pronounceOnTap: boolean;
  /** While a recitation plays, fade every ayah but the one being recited. */
  dimWhilePlaying: boolean;
  /** The learner has touched a word once, so the reader no longer explains what touching does. */
  threadHintSeen: boolean;
  tajweed: boolean;
  /** Study draws each word in its printed Mushaf page font (Uthmani, Tajweed off). */
  mushafGlyphs: boolean;
  translationScale: number;
  readerStyle: TafsirReadingStyle;
  keepScreenOn: boolean;
  layout: ReaderLayout;
  /** How the Mushaf moves. Kept while Study is open, so the Mushaf comes back the way it was left. */
  mushafMotion: MushafMotion;
  /** The reader has picked how the Mushaf moves, so the Pages or Scroll chooser is not shown again. */
  motionChosen: boolean;
  highlightStyle: HighlightStyle;
  glowColour: GlowColour;
  reciterId: ReciterId;
  reciterKind: ReciterKind;
  reciterSource: ReciterSource;
  /**
   * Each reading mode keeps its own reciter: Word by word offers only word-timed reciters, so a
   * whole-surah voice chosen for the Mushaf comes back when the reader returns there.
   * The `reciter*` fields above are always the active mode's pick.
   */
  wordReciter: ReciterRef;
  readingReciter: ReciterRef;
  /** Mushaf, paged or scrolling: highlight each ayah as it is recited (off = non-stop listening, no highlight). */
  followRecitation: boolean;
  translationId: number;
  /** Which printed-mushaf colour scheme the Mushaf layout uses. */
  mushafStyle: MushafPaperId;
  setTranslationScale: (scale: number) => void;
  setFontScale: (scale: number) => void;
  setScript: (script: Script) => void;
  setShowTranslation: (show: boolean) => void;
  setShowWordMeanings: (show: boolean) => void;
  setShowTransliteration: (show: boolean) => void;
  /** One choice for the line under each word: its meaning, its sound, or nothing. */
  setWordLine: (line: WordLine) => void;
  setStudyShow: (show: StudyShow) => void;
  setShowKnownWords: (show: boolean) => void;
  setComprehensionLens: (show: boolean) => void;
  setRecallMode: (enabled: boolean) => void;
  setRecallHide: (hide: RecallHide) => void;
  setPronounceOnTap: (enabled: boolean) => void;
  setDimWhilePlaying: (enabled: boolean) => void;
  setTajweed: (show: boolean) => void;
  setMushafGlyphs: (on: boolean) => void;
  setReaderStyle: (style: TafsirReadingStyle) => void;
  setKeepScreenOn: (keepScreenOn: boolean) => void;
  setLayout: (layout: ReaderLayout) => void;
  /** Picks how the Mushaf moves and records that the choice was made. */
  setMushafMotion: (motion: MushafMotion) => void;
  setHighlightStyle: (style: HighlightStyle) => void;
  setGlowColour: (colour: GlowColour) => void;
  setReciter: (id: ReciterId, kind?: ReciterKind, source?: ReciterSource) => void;
  setFollowRecitation: (follow: boolean) => void;
  setTranslation: (id: number) => void;
  setMushafStyle: (id: MushafPaperId) => void;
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
  recallHide: 'meaning',
  pronounceOnTap: false,
  dimWhilePlaying: false,
  threadHintSeen: false,
  tajweed: false,
  mushafGlyphs: true,
  readerStyle: 'classic' as TafsirReadingStyle,
  highlightStyle: 'glow' as HighlightStyle,
  glowColour: 'accent' as GlowColour,
  mushafStyle: 'green' as MushafPaperId,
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
  | 'mushafGlyphs'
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
    state.mushafGlyphs !== READER_VISUAL_DEFAULTS.mushafGlyphs ||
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

export interface ReciterRef {
  id: ReciterId;
  kind: ReciterKind;
  source: ReciterSource;
}

const AFASY: ReciterRef = { id: 7, kind: 'ayah', source: 'qf' };

/** Word by word is the one mode that follows the recitation word by word. */
export const layoutNeedsWordTimings = (layout: ReaderLayout) => layout === 'wordByWord';

/** Whether `layout` offers this reciter: Word by word only word-timed ones, the others every one. */
export function reciterFitsLayout(r: ReciterRef, layout: ReaderLayout): boolean {
  return !layoutNeedsWordTimings(layout) || reciterTiming(r.id, r.kind, r.source) === 'word';
}

/** A saved reciter that is still offered (and fits `layout`), or Mishari al-Afasy. */
function validReciter(raw: unknown, layout: ReaderLayout): ReciterRef {
  const r = (raw ?? {}) as Partial<ReciterRef>;
  const kind: ReciterKind = r.kind === 'chapter' ? 'chapter' : 'ayah';
  const source: ReciterSource = r.source === 'alquranCloud' || r.source === 'mp3quran' ? r.source : 'qf';
  if (typeof r.id === 'number' || typeof r.id === 'string') {
    const ref = currentReciterKey({ id: r.id, kind, source });
    if (isPopularReciter(ref.id, ref.kind, ref.source) && reciterFitsLayout(ref, layout)) return ref;
  }
  return AFASY;
}

const activeFields = (r: ReciterRef) => ({ reciterId: r.id, reciterKind: r.kind, reciterSource: r.source });

/** The two per-mode reciters, upgrading a single pick saved before modes kept their own. */
function savedReciters(
  saved: Partial<ReaderSettings>,
  layout: ReaderLayout,
): Pick<ReaderSettings, 'reciterId' | 'reciterKind' | 'reciterSource' | 'wordReciter' | 'readingReciter'> {
  const legacy = { id: saved.reciterId, kind: saved.reciterKind, source: saved.reciterSource };
  const wordReciter = validReciter(saved.wordReciter ?? legacy, 'wordByWord');
  const readingReciter = validReciter(saved.readingReciter ?? legacy, 'mushaf');
  const active = layoutNeedsWordTimings(layout) ? wordReciter : readingReciter;
  return { ...activeFields(active), wordReciter, readingReciter };
}

/**
 * The saved layout and Mushaf motion. Free roam used to be a third layout: it is now the Mushaf
 * scrolling. A Mushaf saved before the motion existed turned pages, so it still does, and neither
 * reader is asked again. Someone who has only used Study is asked on first opening the Mushaf.
 */
function savedSurface(saved: Record<string, unknown>): Pick<ReaderSettings, 'layout' | 'mushafMotion' | 'motionChosen'> {
  if (saved.layout === 'freeroam') return { layout: 'mushaf', mushafMotion: 'scroll', motionChosen: true };
  const layout: ReaderLayout = saved.layout === 'mushaf' ? 'mushaf' : 'wordByWord';
  if (saved.mushafMotion === 'pages' || saved.mushafMotion === 'scroll') {
    return { layout, mushafMotion: saved.mushafMotion, motionChosen: saved.motionChosen === true };
  }
  return { layout, mushafMotion: 'pages', motionChosen: layout === 'mushaf' };
}

/** Brings settings saved by an older app version up to date. */
export function migrateReaderSettings(saved: unknown, version: number): unknown {
  if (version < 1 && saved && typeof saved === 'object') return { ...saved, highlightStyle: 'glow' };
  return saved;
}

export function mergeReaderSettings(persisted: unknown, current: ReaderSettings): ReaderSettings {
  const saved = { ...((persisted ?? {}) as Partial<ReaderSettings> & Record<string, unknown>) };
  delete saved.edition;
  const surface = savedSurface(saved);
  const { layout } = surface;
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
    comprehensionLens: saved.comprehensionLens === true,
    recallMode: typeof saved.recallMode === 'boolean' ? saved.recallMode : false,
    recallHide: saved.recallHide === 'arabic' ? 'arabic' : 'meaning',
    pronounceOnTap: typeof saved.pronounceOnTap === 'boolean' ? saved.pronounceOnTap : false,
    dimWhilePlaying: saved.dimWhilePlaying === true,
    threadHintSeen: saved.threadHintSeen === true,
    tajweed: typeof saved.tajweed === 'boolean' ? saved.tajweed : false,
    mushafGlyphs: saved.mushafGlyphs !== false,
    translationScale: typeof saved.translationScale === 'number' ? clampTranslationScale(saved.translationScale) : 1,
    readerStyle: ['classic', 'paper', 'easy', 'night', 'highContrast'].includes(saved.readerStyle ?? '') ? saved.readerStyle! : 'classic',
    keepScreenOn: typeof saved.keepScreenOn === 'boolean' ? saved.keepScreenOn : false,
    ...surface,
    highlightStyle: ['box', 'glow'].includes(saved.highlightStyle ?? '') ? saved.highlightStyle! : 'glow',
    glowColour: (GLOW_COLOURS as readonly string[]).includes(saved.glowColour ?? '') ? saved.glowColour! : 'accent',
    ...savedReciters(saved, layout),
    followRecitation: typeof saved.followRecitation === 'boolean' ? saved.followRecitation : true,
    mushafStyle: (MUSHAF_PAPER_IDS as readonly string[]).includes(saved.mushafStyle ?? '') ? saved.mushafStyle! : 'green',
  };
}

export const useReaderSettings = create<ReaderSettings>()(
  persist(
    (set, get) => ({
      fontScale: 1,
      script: 'uthmani',
      showTranslation: true,
      showWordMeanings: true,
      showTransliteration: false,
      showKnownWords: true,
      comprehensionLens: false,
      recallMode: false,
      recallHide: 'meaning',
      pronounceOnTap: false,
      dimWhilePlaying: false,
      threadHintSeen: false,
      tajweed: false,
      mushafGlyphs: true,
      translationScale: 1,
      readerStyle: 'classic',
      keepScreenOn: false,
      layout: 'wordByWord',
      mushafMotion: 'pages',
      motionChosen: false,
      highlightStyle: 'glow',
      glowColour: 'accent',
      reciterId: 7,
      reciterKind: 'ayah',
      reciterSource: 'qf',
      wordReciter: AFASY,
      readingReciter: AFASY,
      followRecitation: true,
      translationId: 20,
      mushafStyle: 'green',
      setFontScale: (scale) => set({ fontScale: clampScale(scale) }),
      setTranslationScale: (scale) => set({ translationScale: clampTranslationScale(scale) }),
      setScript: (script) => set({ script }),
      setShowTranslation: (showTranslation) => set({ showTranslation }),
      setShowWordMeanings: (showWordMeanings) => set({ showWordMeanings }),
      setShowTransliteration: (showTransliteration) => set({ showTransliteration }),
      setWordLine: (line) => set({ showWordMeanings: line === 'meaning', showTransliteration: line === 'translit' }),
      setStudyShow: (show) => set(studyShowSettings(show)),
      setShowKnownWords: (showKnownWords) => set({ showKnownWords }),
      setComprehensionLens: (comprehensionLens) => set({ comprehensionLens }),
      setRecallMode: (recallMode) => set({ recallMode }),
      setRecallHide: (recallHide) => set({ recallHide }),
      setPronounceOnTap: (pronounceOnTap) => set({ pronounceOnTap }),
      setDimWhilePlaying: (dimWhilePlaying) => set({ dimWhilePlaying }),
      setTajweed: (tajweed) => set({ tajweed }),
      setMushafGlyphs: (mushafGlyphs) => set({ mushafGlyphs }),
      setReaderStyle: (readerStyle) => set({ readerStyle }),
      setKeepScreenOn: (keepScreenOn) => set({ keepScreenOn }),
      setLayout: (layout) => {
        const { wordReciter, readingReciter } = get();
        set({ layout, ...activeFields(layoutNeedsWordTimings(layout) ? wordReciter : readingReciter) });
      },
      setMushafMotion: (mushafMotion) => set({ mushafMotion, motionChosen: true }),
      setHighlightStyle: (highlightStyle) => set({ highlightStyle }),
      setGlowColour: (glowColour) => set({ glowColour }),
      setReciter: (reciterId, reciterKind = 'ayah', reciterSource = 'qf') => {
        const ref: ReciterRef = { id: reciterId, kind: reciterKind, source: reciterSource };
        const word = layoutNeedsWordTimings(get().layout);
        // A word-timed pick made in the Mushaf also suits Word by word; an untimed one never lands there.
        set({
          reciterId,
          reciterKind,
          reciterSource,
          ...(word ? { wordReciter: ref } : { readingReciter: ref }),
        });
      },
      setFollowRecitation: (followRecitation) => set({ followRecitation }),
      setTranslation: (translationId) => set({ translationId }),
      setMushafStyle: (mushafStyle) => set({ mushafStyle }),
      resetVisualSettings: () => set({ ...READER_VISUAL_DEFAULTS }),
    }),
    {
      name: 'jariya.reader',
      storage: createJSONStorage(() => AsyncStorage),
      // v1: Glow became the default word highlight. Box was the old default and few people
      // found the setting, so saved readers move to Glow once; they can switch back.
      version: 1,
      migrate: migrateReaderSettings,
      partialize: ({ fontScale, script, showTranslation, showWordMeanings, showTransliteration, showKnownWords, recallMode, recallHide, pronounceOnTap, dimWhilePlaying, tajweed, mushafGlyphs, translationScale, readerStyle, keepScreenOn, layout, mushafMotion, motionChosen, highlightStyle, glowColour, reciterId, reciterKind, reciterSource, wordReciter, readingReciter, followRecitation, translationId, mushafStyle, threadHintSeen }) => ({
        fontScale,
        script,
        showTranslation,
        showWordMeanings,
        showTransliteration,
        showKnownWords,
        recallMode,
        recallHide,
        pronounceOnTap,
        dimWhilePlaying,
        tajweed,
        mushafGlyphs,
        translationScale,
        readerStyle,
        keepScreenOn,
        layout,
        mushafMotion,
        motionChosen,
        highlightStyle,
        glowColour,
        reciterId,
        reciterKind,
        reciterSource,
        wordReciter,
        readingReciter,
        followRecitation,
        translationId,
        mushafStyle,
        threadHintSeen,
      }),
      merge: (persisted, current) => mergeReaderSettings(persisted, current),
    },
  ),
);

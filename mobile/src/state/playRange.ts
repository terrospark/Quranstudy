import { create } from 'zustand';

/**
 * Which ayahs a recitation covers: one ayah, from an ayah to the end, the whole surah, the
 * page the listener is on (within this surah), a custom first and last ayah, or from an ayah
 * to the end of its juz or hizb (or the end of the surah, if that comes first).
 */
export type PlayRange = 'ayah' | 'from' | 'surah' | 'page' | 'custom' | 'juz' | 'hizb';

/** Zero-based ayah indexes within a surah, inclusive. */
export interface PlayBounds {
  first: number;
  last: number;
}

interface PlayRangeState {
  /** The chapter whose reader is open; a choice applies to that chapter only. */
  chapter: number | null;
  /** The listener's choice for this session, or null for the default. */
  range: PlayRange | null;
  /** The custom range's first and last ayah, for this session and chapter only. */
  custom: PlayBounds | null;
  /** A reader opened: a different chapter drops the choice. */
  enterChapter: (chapter: number) => void;
  choose: (range: PlayRange) => void;
  setCustom: (bounds: PlayBounds) => void;
  /** The choice for `chapter`, if one was made for it. */
  rangeFor: (chapter: number) => PlayRange | null;
  reset: () => void;
}

/** The "Play" choice: session state only, never persisted (a per-listen intent). */
export const usePlayRange = create<PlayRangeState>()((set, get) => ({
  chapter: null,
  range: null,
  custom: null,
  enterChapter: (chapter) => {
    if (get().chapter !== chapter) set({ chapter, range: null, custom: null });
  },
  choose: (range) => set({ range }),
  setCustom: (custom) => set({ custom }),
  rangeFor: (chapter) => (get().chapter === chapter ? get().range : null),
  reset: () => set({ chapter: null, range: null, custom: null }),
}));

let visibleSource: (() => number | null) | null = null;
/** The open reader registers how to ask which ayah is on screen; the sheets ask through it. */
export const setVisibleVerseSource = (source: (() => number | null) | null) => {
  visibleSource = source;
};
export const visibleVerseNow = (): number | null => visibleSource?.() ?? null;

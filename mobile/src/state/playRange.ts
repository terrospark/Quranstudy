import { create } from 'zustand';

/** Which ayahs a recitation covers: one ayah, from an ayah to the end, or the whole surah. */
export type PlayRange = 'ayah' | 'from' | 'surah';

interface PlayRangeState {
  /** The chapter whose reader is open; a choice applies to that chapter only. */
  chapter: number | null;
  /** The listener's choice for this session, or null for the default. */
  range: PlayRange | null;
  /** A reader opened: a different chapter drops the choice. */
  enterChapter: (chapter: number) => void;
  choose: (range: PlayRange) => void;
  /** The choice for `chapter`, if one was made for it. */
  rangeFor: (chapter: number) => PlayRange | null;
  reset: () => void;
}

/** The "Play" choice: session state only, never persisted (a per-listen intent). */
export const usePlayRange = create<PlayRangeState>()((set, get) => ({
  chapter: null,
  range: null,
  enterChapter: (chapter) => {
    if (get().chapter !== chapter) set({ chapter, range: null });
  },
  choose: (range) => set({ range }),
  rangeFor: (chapter) => (get().chapter === chapter ? get().range : null),
  reset: () => set({ chapter: null, range: null }),
}));

import { useEffect } from 'react';
import { create } from 'zustand';

/** What the Meaning ribbon shows for the selected ayah. The button cycles through them in this order. */
export const RIBBON_SHOWS = ['meaning', 'translit', 'arabic'] as const;
export type RibbonShow = (typeof RIBBON_SHOWS)[number];

interface AyahSelectionState {
  /** The ayah the reader tapped, e.g. "2:6"; null when nothing is selected. */
  verseKey: string | null;
  /** True while a Meaning ribbon is mounted: a tap on a word then selects its ayah instead of opening the word. */
  tapSelects: boolean;
  show: RibbonShow;
  /** Whether the ribbon's word-by-word strip is open. */
  words: boolean;
  /** Selects the ayah; a second tap on the same ayah clears it. */
  toggle: (verseKey: string) => void;
  select: (verseKey: string | null) => void;
  clear: () => void;
  cycleShow: () => void;
  toggleWords: () => void;
  setTapSelects: (on: boolean) => void;
}

/**
 * The ayah selected on the Mushaf page and the ribbon's own state. Not persisted. Each line reads
 * it for itself (like `useMushafHighlights`), so selecting an ayah repaints only the lines it
 * touches and nothing travels through the pager's props.
 */
export const useAyahSelection = create<AyahSelectionState>()((set) => ({
  verseKey: null,
  tapSelects: false,
  show: 'meaning',
  words: false,
  toggle: (verseKey) => set((s) => ({ verseKey: s.verseKey === verseKey ? null : verseKey })),
  select: (verseKey) => set({ verseKey }),
  clear: () => set({ verseKey: null }),
  cycleShow: () => set((s) => ({ show: RIBBON_SHOWS[(RIBBON_SHOWS.indexOf(s.show) + 1) % RIBBON_SHOWS.length] })),
  toggleWords: () => set((s) => ({ words: !s.words })),
  setTapSelects: (tapSelects) => set(tapSelects ? { tapSelects } : { tapSelects, verseKey: null }),
}));

/** The selected ayah if it sits on this line, else null: the line's whole subscription. */
export function useSelectedOnLine(verseKeys: readonly string[]): string | null {
  return useAyahSelection((s) => (s.verseKey && verseKeys.includes(s.verseKey) ? s.verseKey : null));
}

/**
 * Turns "tap an ayah to select it" on for as long as the caller is mounted. The screen that mounts
 * `MeaningRibbon` calls this; without it a word tap keeps opening the word, so nothing is ever
 * selected with no ribbon to show it.
 */
export function useAyahTapSelection(on = true): void {
  useEffect(() => {
    if (!on) return;
    useAyahSelection.getState().setTapSelects(true);
    return () => useAyahSelection.getState().setTapSelects(false);
  }, [on]);
}

/** The ayah before or after `verseKey` within its surah, or null at either end. */
export function neighbourAyah(verseKey: string, step: -1 | 1, versesCount: number | undefined): string | null {
  const [chapter, verse] = verseKey.split(':').map(Number);
  const next = verse + step;
  if (!chapter || !verse || next < 1 || (versesCount !== undefined && next > versesCount)) return null;
  return `${chapter}:${next}`;
}

import { create } from 'zustand';

/**
 * The surah the learner chose to recite from on the Memorize tab, shared by the panel and /recite.
 * Null means "let Jariya choose" from what is due. Kept for this run of the app only, so the
 * suggestion from the learner's own memorizing comes back next time.
 */
interface ReciteChoiceState {
  chapter: number | null;
  choose: (chapter: number | null) => void;
}

export const useReciteChoice = create<ReciteChoiceState>()((set) => ({
  chapter: null,
  choose: (chapter) => set({ chapter }),
}));

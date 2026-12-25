import { create } from 'zustand';

export type AmountUnit = 'ayat' | 'pages';

/** How much the learner asked to recite: a number of ayat, or of printed pages. */
export interface ReciteAmount {
  unit: AmountUnit;
  count: number;
  /** Where the passage starts, held still once the learner has pointed at where it ends. */
  from?: { chapter: number; verse: number };
}

/**
 * What the learner chose to recite, shared by the Memorize tab's panel, the surah sheet and /recite.
 * A null surah or amount means "let Jariya choose" from what is due. Kept for this run of the app only,
 * so the suggestion from the learner's own memorizing comes back next time.
 */
interface ReciteChoiceState {
  chapter: number | null;
  amount: ReciteAmount | null;
  /** Another surah keeps the amount; null goes back to the whole suggestion. */
  choose: (chapter: number | null) => void;
  setAmount: (amount: ReciteAmount | null) => void;
}

export const useReciteChoice = create<ReciteChoiceState>()((set) => ({
  chapter: null,
  amount: null,
  choose: (chapter) =>
    set((s) => ({
      chapter,
      amount: chapter === null || !s.amount ? null : { unit: s.amount.unit, count: s.amount.count },
    })),
  setAmount: (amount) => set({ amount }),
}));

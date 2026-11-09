import { create } from 'zustand';

export type SurahField = 'from' | 'to';

interface TargetDraft {
  from: number | null;
  to: number | null;
  /** Bumped on each pick so the target sheet can tell a pick from an `open`. */
  rev: number;
  /** The target sheet hands over its current range before pushing the picker. */
  open: (from: number | null, to: number | null) => void;
  /** The surah picker writes the choice back. */
  pick: (field: SurahField, chapter: number) => void;
  /** The target sheet clears the draft when it closes. */
  reset: () => void;
}

/** Carries the surah range between the target sheet and the surah picker sheet. */
export const useTargetDraft = create<TargetDraft>()((set) => ({
  from: null,
  to: null,
  rev: 0,
  open: (from, to) => set({ from, to }),
  pick: (field, chapter) => set((s) => ({ [field]: chapter, rev: s.rev + 1 })),
  reset: () => set({ from: null, to: null }),
}));

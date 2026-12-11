import { create } from 'zustand';

/** Where a read-back stood when the Learner left it (H9): the next word, tiles used and slips. */
export interface ReadBackProgress {
  /** The slot keys it was made for; progress for a different set of meanings is dropped. */
  signature: string;
  filled: number;
  used: Record<string, number>;
  slips: number;
}

interface Store {
  readBacks: Record<string, ReadBackProgress>;
  save: (key: string, progress: ReadBackProgress) => void;
  clear: (key: string) => void;
}

/**
 * In-memory only: a read-back left half way is picked up again while the app stays open. It holds
 * no Quran text, only counts and gloss keys, and it is never sent anywhere.
 */
export const useLessonProgress = create<Store>((set) => ({
  readBacks: {},
  save: (key, progress) => set((s) => ({ readBacks: { ...s.readBacks, [key]: progress } })),
  clear: (key) =>
    set((s) => {
      if (!(key in s.readBacks)) return s;
      const { [key]: _gone, ...rest } = s.readBacks;
      return { readBacks: rest };
    }),
}));

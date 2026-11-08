import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface LearnerState {
  /** Null means "use the default learner from /v1/me". */
  learnerId: string | null;
  setLearner: (id: string | null) => void;
}

export const useLearner = create<LearnerState>()(
  persist(
    (set) => ({ learnerId: null, setLearner: (id) => set({ learnerId: id }) }),
    {
      name: 'jariya.learner',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ learnerId: s.learnerId }),
    },
  ),
);

interface CelebrationState {
  pending: boolean;
  mark: () => void;
  /** Returns whether a celebration was pending, and clears it. */
  take: () => boolean;
}

export const useCelebration = create<CelebrationState>()((set, get) => ({
  pending: false,
  mark: () => set({ pending: true }),
  take: () => {
    const was = get().pending;
    if (was) set({ pending: false });
    return was;
  },
}));

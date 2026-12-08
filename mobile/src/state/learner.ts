import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface LearnerState {
  /** Null means "use the default learner from /v1/me". */
  learnerId: string | null;
  setLearner: (id: string | null) => void;
  /** The learner Today last showed, so the next cold start can ask for their day before /v1/me answers. */
  lastActive: string | null;
  rememberActive: (id: string | null) => void;
}

export const useLearner = create<LearnerState>()(
  persist(
    (set) => ({
      learnerId: null,
      setLearner: (id) => set({ learnerId: id }),
      lastActive: null,
      rememberActive: (id) => set({ lastActive: id }),
    }),
    {
      name: 'jariya.learner',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ learnerId: s.learnerId, lastActive: s.lastActive }),
    },
  ),
);

interface CelebrationState {
  /** The last local date (yyyy-mm-dd) the session-complete screen opened, per learner. */
  shown: Record<string, string>;
  shouldShow: (learnerId: string, date: string) => boolean;
  markShown: (learnerId: string, date: string) => void;
}

/** Once per learner per day, and it survives a restart. */
export const useCelebration = create<CelebrationState>()(
  persist(
    (set, get) => ({
      shown: {},
      shouldShow: (learnerId, date) => get().shown[learnerId] !== date,
      markShown: (learnerId, date) => set((s) => ({ shown: { ...s.shown, [learnerId]: date } })),
    }),
    {
      name: 'jariya.celebrated',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ shown: s.shown }),
    },
  ),
);

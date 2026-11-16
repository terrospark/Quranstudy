import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type StepKind = 'read' | 'review' | 'root' | 'reflect';
export type StepState = 'todo' | 'done' | 'skipped';
export type DailySession = { date: string; steps: { kind: StepKind; state: StepState }[] };

/** The first step still to do, or null once every step is done or skipped. */
export function currentStep(s: DailySession): { kind: StepKind; index: number } | null {
  const index = s.steps.findIndex((x) => x.state === 'todo');
  return index === -1 ? null : { kind: s.steps[index]!.kind, index };
}

export const isFinished = (s: DailySession): boolean => currentStep(s) === null;

interface DailySessionState {
  byLearner: Record<string, DailySession>;
  /** Today's session for the learner; one from another date counts as none. */
  sessionFor: (learnerId: string | null, date: string) => DailySession | null;
  start: (learnerId: string, date: string, kinds: StepKind[]) => void;
  complete: (learnerId: string, kind: StepKind) => void;
  skip: (learnerId: string, kind: StepKind) => void;
  clear: () => void;
}

/** One guided session per learner per day; it survives a restart and resumes until midnight. */
export const useDailySession = create<DailySessionState>()(
  persist(
    (set, get) => {
      const mark = (learnerId: string, kind: StepKind, state: StepState) =>
        set((s) => {
          const session = s.byLearner[learnerId];
          if (!session) return s;
          const steps = session.steps.map((x) => (x.kind === kind ? { ...x, state } : x));
          return { byLearner: { ...s.byLearner, [learnerId]: { ...session, steps } } };
        });
      return {
        byLearner: {},
        sessionFor: (learnerId, date) => {
          const session = learnerId ? get().byLearner[learnerId] : undefined;
          return session && session.date === date ? session : null;
        },
        start: (learnerId, date, kinds) =>
          set((s) => ({
            byLearner: {
              ...s.byLearner,
              [learnerId]: { date, steps: kinds.map((kind) => ({ kind, state: 'todo' as const })) },
            },
          })),
        complete: (learnerId, kind) => mark(learnerId, kind, 'done'),
        skip: (learnerId, kind) => mark(learnerId, kind, 'skipped'),
        clear: () => set({ byLearner: {} }),
      };
    },
    {
      name: 'jariya.session',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ byLearner: s.byLearner }),
    },
  ),
);

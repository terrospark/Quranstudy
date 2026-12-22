import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DayPreset } from '../features/onboarding/dayChoice';

/** Who the app is being set up for. */
export type Audience = 'me' | 'child' | 'both';
/** How comfortably the learner reads Arabic. */
export type ArabicLevel = 'beginner' | 'some' | 'fluent';

interface WelcomeState {
  /** The first-open questions are asked once per install, then never again. */
  done: boolean;
  audience: Audience | null;
  level: ArabicLevel | null;
  /** Which day the person chose in the welcome. Null until they choose one. */
  preset: DayPreset | null;
  /** The welcome was answered, not skipped, so this phone is a new start. */
  fresh: boolean;
  /** The "Make it yours" card on Today was closed with Done. */
  lookDismissed: boolean;
  /** The first-open reminders pop-up has been answered or dismissed. */
  remindersAsked: boolean;
  /** A guest asked for the daily-portion reminder; switched on once they have a learner. */
  portionWish: boolean;
  /**
   * Someone signed out or deleted their account on this phone after the welcome was done, so its
   * answers were dropped. The next account with no profile is asked again before the name form.
   */
  stale: boolean;
  setPreset: (preset: DayPreset | null) => void;
  dismissLook: () => void;
  setRemindersAsked: (asked: boolean) => void;
  setPortionWish: (wish: boolean) => void;
  complete: (audience: Audience, level: ArabicLevel | null) => void;
  skip: () => void;
  /** The person who answered has left this phone: drop their answers, keep the fact that the welcome was seen. */
  forget: () => void;
}

export const useWelcome = create<WelcomeState>()(
  persist(
    (set) => ({
      done: false,
      audience: null,
      level: null,
      preset: null,
      fresh: false,
      lookDismissed: false,
      remindersAsked: false,
      portionWish: false,
      stale: false,
      setPreset: (preset) => set({ preset }),
      dismissLook: () => set({ lookDismissed: true }),
      setRemindersAsked: (remindersAsked) => set({ remindersAsked }),
      setPortionWish: (portionWish) => set({ portionWish }),
      complete: (audience, level) => set({ done: true, audience, level, fresh: true, stale: false }),
      skip: () => set({ done: true, stale: false }),
      forget: () =>
        set((s) => ({
          audience: null,
          level: null,
          preset: null,
          fresh: false,
          lookDismissed: false,
          portionWish: false,
          // A phone that never finished the welcome still gets it from the start, as a new install does.
          stale: s.done,
        })),
    }),
    { name: 'jariya.welcome', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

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
  setPreset: (preset: DayPreset | null) => void;
  dismissLook: () => void;
  setRemindersAsked: (asked: boolean) => void;
  setPortionWish: (wish: boolean) => void;
  complete: (audience: Audience, level: ArabicLevel | null) => void;
  skip: () => void;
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
      setPreset: (preset) => set({ preset }),
      dismissLook: () => set({ lookDismissed: true }),
      setRemindersAsked: (remindersAsked) => set({ remindersAsked }),
      setPortionWish: (portionWish) => set({ portionWish }),
      complete: (audience, level) => set({ done: true, audience, level, fresh: true }),
      skip: () => set({ done: true }),
    }),
    { name: 'jariya.welcome', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

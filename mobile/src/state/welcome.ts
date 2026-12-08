import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Who the app is being set up for. */
export type Audience = 'me' | 'child' | 'both';
/** How comfortably the learner reads Arabic. */
export type ArabicLevel = 'beginner' | 'some' | 'fluent';

interface WelcomeState {
  /** The first-open questions are asked once per install, then never again. */
  done: boolean;
  audience: Audience | null;
  level: ArabicLevel | null;
  /** The first-open reminders pop-up has been answered or dismissed. */
  remindersAsked: boolean;
  /** A guest asked for the daily-portion reminder; switched on once they have a learner. */
  portionWish: boolean;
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
      remindersAsked: false,
      portionWish: false,
      setRemindersAsked: (remindersAsked) => set({ remindersAsked }),
      setPortionWish: (portionWish) => set({ portionWish }),
      complete: (audience, level) => set({ done: true, audience, level }),
      skip: () => set({ done: true }),
    }),
    { name: 'jariya.welcome', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

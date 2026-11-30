import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useLearner } from '../state/learner';
import { useWelcome } from '../state/welcome';
import { formatMessage } from './format';
import { languages, type LanguageCode, type MessageKey } from './generated/catalog';
import { isVisible, resolveDeviceLanguage } from './language';

interface InterfaceLanguageState {
  /** The Account's Interface Language; null until someone picks one. */
  account: LanguageCode | null;
  /** A Learner's own Interface Language, when it differs from the Account's. */
  byLearner: Record<string, LanguageCode>;
  /** `learnerId` null sets the Account's language. */
  setLanguage: (code: LanguageCode, learnerId: string | null) => void;
}

export const useInterfaceLanguage = create<InterfaceLanguageState>()(
  persist(
    (set) => ({
      account: null,
      byLearner: {},
      setLanguage: (code, learnerId) =>
        set((s) => (learnerId === null ? { account: code } : { byLearner: { ...s.byLearner, [learnerId]: code } })),
    }),
    {
      name: 'jariya.interfaceLanguage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ account: s.account, byLearner: s.byLearner }),
    },
  ),
);

function pick(account: LanguageCode | null, byLearner: Record<string, LanguageCode>, learnerId: string | null, welcomed: boolean): LanguageCode {
  const own = learnerId ? byLearner[learnerId] : undefined;
  if (own && isVisible(own)) return own;
  if (account && isVisible(account)) return account;
  // Installs from before the picker existed keep English until someone chooses.
  if (welcomed) return 'en';
  return resolveDeviceLanguage(getLocales());
}

/** The language the interface speaks right now: Learner, then Account, then device (fresh installs only). */
export function currentLanguage(): LanguageCode {
  const { account, byLearner } = useInterfaceLanguage.getState();
  return pick(account, byLearner, useLearner.getState().learnerId, useWelcome.getState().done);
}

/** Interface text for `key` in the current language. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  return formatMessage(currentLanguage(), key, params);
}

/** The current language; re-renders when the choice, the active Learner or onboarding changes. */
export function useLanguageCode(): LanguageCode {
  const account = useInterfaceLanguage((s) => s.account);
  const byLearner = useInterfaceLanguage((s) => s.byLearner);
  const learnerId = useLearner((s) => s.learnerId);
  const welcomed = useWelcome((s) => s.done);
  return pick(account, byLearner, learnerId, welcomed);
}

/** The current Interface Language's own name ("Hausa", "العربية"), for Settings. */
export function useLanguageName(): string {
  const code = useLanguageCode();
  return languages.find((l) => l.code === code)?.nativeName ?? code;
}

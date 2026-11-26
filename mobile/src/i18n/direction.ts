import * as Updates from 'expo-updates';
import { useEffect, useSyncExternalStore } from 'react';
import { DevSettings, I18nManager } from 'react-native';
import { useLearner } from '../state/learner';
import { useWelcome } from '../state/welcome';
import type { LanguageCode } from './generated/catalog';
import { isRtl } from './language';
import { useInterfaceLanguage, useLanguageCode } from './store';

/**
 * Point the layout at `code`'s direction. React Native only flips the layout after a restart,
 * so `needsRestart` says whether the app must reload before the new direction shows.
 */
export function applyDirection(code: LanguageCode): { needsRestart: boolean } {
  const rtl = isRtl(code);
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL === rtl) return { needsRestart: false };
  I18nManager.forceRTL(rtl);
  return { needsRestart: true };
}

/** Reload the app so a new layout direction takes effect. */
export async function restartForDirection(): Promise<void> {
  try {
    await Updates.reloadAsync();
  } catch {
    // expo-updates can't reload in some development builds.
    DevSettings.reload();
  }
}

const stores = [useInterfaceLanguage, useLearner, useWelcome];
const hydrated = () => stores.every((s) => s.persist.hasHydrated());
const subscribe = (notify: () => void) => {
  const offs = stores.map((s) => s.persist.onFinishHydration(notify));
  return () => offs.forEach((off) => off());
};

/**
 * True once the saved language, Learner and onboarding state have loaded, so the first screen
 * opens in the right language. Applies that language's direction whenever it changes; a
 * declined restart is picked up here at the next launch.
 */
export function useStartupDirection(): boolean {
  const ready = useSyncExternalStore(subscribe, hydrated, hydrated);
  const code = useLanguageCode();
  useEffect(() => {
    if (ready) applyDirection(code);
  }, [ready, code]);
  return ready;
}

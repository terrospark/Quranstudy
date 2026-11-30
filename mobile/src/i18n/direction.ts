import * as Updates from 'expo-updates';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, DevSettings, I18nManager } from 'react-native';
import { useLearner } from '../state/learner';
import { useWelcome } from '../state/welcome';
import { formatMessage } from './format';
import type { LanguageCode, MessageKey } from './generated/catalog';
import { isRtl } from './language';
import { useInterfaceLanguage, useLanguageCode } from './store';

/**
 * Point the layout at `code`'s direction. React Native only flips the layout after a restart,
 * so `needsRestart` says whether the app must reload before the new direction shows.
 */
export function applyDirection(code: LanguageCode): { needsRestart: boolean } {
  const rtl = isRtl(code);
  // On Android a layout is RTL when forced, or when allowed and the device language is RTL, so an
  // LTR choice must also stop allowing RTL or an Arabic-locale phone would stay mirrored.
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return { needsRestart: I18nManager.isRTL !== rtl };
}

/** The pending direction the user was last asked to restart for; null when none is pending. */
let askedFor: boolean | null = null;

/** For tests: forget earlier restart prompts. */
export function resetRestartPrompt(): void {
  askedFor = null;
}

/** Ask, in `code`'s language, to restart so its direction shows. The choice is saved either way. */
export function askToRestart(code: LanguageCode, onLater?: () => void): void {
  askedFor = isRtl(code);
  const say = (key: MessageKey) => formatMessage(code, key);
  Alert.alert(say('languageRestartTitle'), say('languageRestartBody'), [
    { text: say('languageRestartLater'), style: 'cancel', onPress: onLater },
    { text: say('languageRestartNow'), onPress: () => void restartForDirection() },
  ]);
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
  const loaded = useSyncExternalStore(subscribe, hydrated, hydrated);
  // A store whose saved entry can't be read never reports hydration; open with defaults rather
  // than a blank screen.
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (loaded) return undefined;
    const timer = setTimeout(() => setGaveUp(true), HYDRATION_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [loaded]);
  const ready = loaded || gaveUp;
  const code = useLanguageCode();
  useEffect(() => {
    if (!ready) return;
    // Also covers switching to a Learner whose language has the other direction. The picker asks
    // for its own saves, so a change it already asked about is not asked twice.
    if (!applyDirection(code).needsRestart) {
      askedFor = null;
      return;
    }
    // A fresh install is on the picker with the device's language preselected; nothing is chosen
    // yet, and the picker asks when it is.
    const choosing = useInterfaceLanguage.getState().account === null && !useWelcome.getState().done;
    if (!choosing && askedFor !== isRtl(code)) askToRestart(code);
  }, [ready, code]);
  return ready;
}

const HYDRATION_TIMEOUT_MS = 3000;

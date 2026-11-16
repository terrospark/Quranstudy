import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useIsFocused } from 'expo-router';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { useThemeSettings } from '../theme/settings';

interface A11yFlags {
  reduceMotion: boolean;
  reduceTransparency: boolean;
}

/** One store for the system's accessibility flags; every `useA11y()` reads it. */
const useA11yStore = create<A11yFlags>(() => ({ reduceMotion: false, reduceTransparency: false }));

const setFlag = (key: keyof A11yFlags) => (value: boolean) => {
  if (useA11yStore.getState()[key] !== value) useA11yStore.setState({ [key]: value });
};

let subscriptions: { remove(): void }[] | null = null;

/**
 * Re-reads both flags and, once per app, installs the change listeners. Cheap to call on
 * every mount: two native reads and no re-render unless a flag actually changed.
 */
export function refreshA11y(): void {
  void AccessibilityInfo.isReduceMotionEnabled().then(setFlag('reduceMotion'));
  void AccessibilityInfo.isReduceTransparencyEnabled().then(setFlag('reduceTransparency'));
  if (subscriptions) return;
  subscriptions = [
    AccessibilityInfo.addEventListener('reduceMotionChanged', setFlag('reduceMotion')),
    AccessibilityInfo.addEventListener('reduceTransparencyChanged', setFlag('reduceTransparency')),
  ];
}

/** Drops the listeners and the cached flags, so a test can mock `AccessibilityInfo` afresh. */
export function resetA11yForTests(): void {
  subscriptions?.forEach((s) => s.remove());
  subscriptions = null;
  useA11yStore.setState({ reduceMotion: false, reduceTransparency: false });
}

export function useA11y(): A11yFlags {
  useEffect(refreshA11y, []);
  return useA11yStore(useShallow((s) => ({ reduceMotion: s.reduceMotion, reduceTransparency: s.reduceTransparency })));
}

/** True when the frosted glass look is allowed. */
export function useGlassOn(): boolean {
  const reduceGlass = useThemeSettings((s) => s.reduceGlass);
  const { reduceMotion, reduceTransparency } = useA11y();
  return !reduceGlass && !reduceTransparency && !reduceMotion;
}

/** Focus of the enclosing screen; true when there is no navigator (plain unit tests). */
export function useScreenFocused(): boolean {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

/** True while the app is foregrounded and the enclosing screen is focused. */
export function useIsActive(): boolean {
  const focused = useScreenFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return focused && appActive;
}

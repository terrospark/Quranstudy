import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import { useIsFocused } from 'expo-router';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { useInLookPreview, useLook } from '../theme/look';
import { useThemeSettings } from '../theme/settings';

interface A11yFlags {
  reduceMotion: boolean;
  reduceTransparency: boolean;
  boldText: boolean;
  increaseContrast: boolean;
}

/** One store for the system's accessibility flags; every `useA11y()` reads it. */
const useA11yStore = create<A11yFlags>(() => ({
  reduceMotion: false,
  reduceTransparency: false,
  boldText: false,
  increaseContrast: false,
}));

const setFlag = (key: keyof A11yFlags) => (value: boolean) => {
  if (useA11yStore.getState()[key] !== value) useA11yStore.setState({ [key]: value });
};

let subscriptions: { remove(): void }[] | null = null;
type OptionalA11yInfo = Omit<typeof AccessibilityInfo, 'isReduceTransparencyEnabled' | 'isBoldTextEnabled' | 'isDarkerSystemColorsEnabled' | 'isHighTextContrastEnabled'> & {
  isReduceTransparencyEnabled?: () => Promise<boolean>;
  isBoldTextEnabled?: () => Promise<boolean>;
  isDarkerSystemColorsEnabled?: () => Promise<boolean>;
  isHighTextContrastEnabled?: () => Promise<boolean>;
};
const optionalA11y = AccessibilityInfo as OptionalA11yInfo;

/** Language metadata for Arabic text runs; keep it off surrounding English copy. */
export const arabicA11y = { accessibilityLanguage: 'ar' } as const;

/** Adds enough padding around a square visual control to make its target at least 44 pt. */
export function hitSlopFor(size: number | { width: number; height: number }): { top: number; right: number; bottom: number; left: number } {
  const width = typeof size === 'number' ? size : size.width;
  const height = typeof size === 'number' ? size : size.height;
  return {
    top: Math.max(0, (44 - height) / 2),
    right: Math.max(0, (44 - width) / 2),
    bottom: Math.max(0, (44 - height) / 2),
    left: Math.max(0, (44 - width) / 2),
  };
}

const readOptional = (read: (() => Promise<boolean>) | undefined, set: (value: boolean) => void) => {
  if (!read) return;
  try {
    void read.call(AccessibilityInfo).then(set).catch(() => undefined);
  } catch {
    // Older native builds, web, and test environments may not expose this preference.
  }
};

/**
 * Re-reads the flags and, once per app, installs the change listeners. Four native reads; no
 * re-render unless a flag actually changed.
 */
export function refreshA11y(): void {
  void AccessibilityInfo.isReduceMotionEnabled().then(setFlag('reduceMotion'));
  // react-native-web has no reduce-transparency reading.
  readOptional(optionalA11y.isReduceTransparencyEnabled, setFlag('reduceTransparency'));
  readOptional(optionalA11y.isBoldTextEnabled, setFlag('boldText'));
  readOptional(
    Platform.OS === 'ios' ? optionalA11y.isDarkerSystemColorsEnabled : optionalA11y.isHighTextContrastEnabled,
    setFlag('increaseContrast'),
  );
  if (subscriptions) return;
  const addListener = AccessibilityInfo.addEventListener as unknown as (
    event: string,
    listener: (value: boolean) => void,
  ) => { remove(): void };
  subscriptions = [
    AccessibilityInfo.addEventListener('reduceMotionChanged', setFlag('reduceMotion')),
    AccessibilityInfo.addEventListener('reduceTransparencyChanged', setFlag('reduceTransparency')),
    ...(optionalA11y.isBoldTextEnabled ? [addListener('boldTextChanged', setFlag('boldText'))] : []),
    ...((Platform.OS === 'ios' ? optionalA11y.isDarkerSystemColorsEnabled : optionalA11y.isHighTextContrastEnabled)
      ? [addListener(Platform.OS === 'ios' ? 'darkerSystemColorsChanged' : 'highTextContrastChanged', setFlag('increaseContrast'))]
      : []),
  ];
}

let watching: { remove(): void } | null = null;

/**
 * Reads the flags once per app and again whenever the app comes back to the front. Hundreds of
 * themed components call this as they mount; only the first does any native work.
 */
function watchA11y(): void {
  if (watching) return;
  refreshA11y();
  watching = AppState.addEventListener('change', (state) => {
    if (state === 'active') refreshA11y();
  });
}

/** Drops the listeners and the cached flags, so a test can mock `AccessibilityInfo` afresh. */
export function resetA11yForTests(): void {
  subscriptions?.forEach((s) => s.remove());
  subscriptions = null;
  watching?.remove();
  watching = null;
  useA11yStore.setState({ reduceMotion: false, reduceTransparency: false, boldText: false, increaseContrast: false });
}

export function useA11y(): Pick<A11yFlags, 'reduceMotion' | 'reduceTransparency'> {
  useEffect(watchA11y, []);
  return useA11yStore(useShallow((s) => ({ reduceMotion: s.reduceMotion, reduceTransparency: s.reduceTransparency })));
}

/** System text-weight and contrast preferences, shared by theme tokens and palette derivation. */
export function useAccessibilityPrefs(): Pick<A11yFlags, 'boldText' | 'increaseContrast'> {
  useEffect(watchA11y, []);
  return useA11yStore(useShallow((s) => ({ boldText: s.boldText, increaseContrast: s.increaseContrast })));
}

/** A lightweight selector for text wrappers; the screen theme owns preference initialization. */
export function useBoldText(): boolean {
  return useA11yStore((s) => s.boldText);
}

/** Synchronous token lookup for SwiftUI modifiers created during a themed render. */
export function getBoldText(): boolean {
  return useA11yStore.getState().boldText;
}

/** True when the frosted glass look is allowed. */
export function useGlassOn(): boolean {
  const minimal = useLook('glass') === 'minimal';
  const savedReduce = useThemeSettings((s) => s.reduceGlass);
  const reduceGlass = useInLookPreview() ? minimal : minimal || savedReduce;
  const { reduceMotion, reduceTransparency } = useA11y();
  return !reduceGlass && !reduceTransparency && !reduceMotion;
}

/**
 * How strongly decoration behind the glass (the hero lattice, the prayer sky) is drawn:
 * 0 hides it (Minimal, or glass off for accessibility), 1 is Balanced, Immersive is stronger.
 */
export function useDecorStrength(): number {
  const glass = useLook('glass');
  const { reduceTransparency } = useA11y();
  if (glass === 'minimal' || reduceTransparency) return 0;
  return glass === 'immersive' ? 1.6 : 1;
}

/** Focus of the enclosing screen; true when there is no navigator (plain unit tests). */
export function useScreenFocused(): boolean {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

/**
 * Says a line that has just appeared to VoiceOver. `accessibilityLiveRegion` does this on Android
 * only. What is there on arrival is not said, because the screen reader reads the screen itself.
 * `turn` makes the same line count as new, such as a second wrong pick with the same answer.
 */
export function useAnnounce(text: string | null | undefined, turn: string | number = 0): void {
  const focused = useScreenFocused();
  const line = text?.trim() ?? '';
  const now = `${turn}|${line}`;
  const last = useRef(now);
  useEffect(() => {
    if (last.current === now) return;
    last.current = now;
    if (Platform.OS === 'ios' && focused && line) AccessibilityInfo.announceForAccessibility(line);
  }, [now, line, focused]);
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

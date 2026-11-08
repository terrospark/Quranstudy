import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useThemeSettings } from '../theme/settings';

export function useA11y(): { reduceMotion: boolean; reduceTransparency: boolean } {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduceMotion(v));
    AccessibilityInfo.isReduceTransparencyEnabled().then((v) => alive && setReduceTransparency(v));
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    const transparency = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      setReduceTransparency,
    );
    return () => {
      alive = false;
      motion.remove();
      transparency.remove();
    };
  }, []);

  return { reduceMotion, reduceTransparency };
}

/** True when the frosted glass look is allowed. */
export function useGlassOn(): boolean {
  const reduceGlass = useThemeSettings((s) => s.reduceGlass);
  const { reduceMotion, reduceTransparency } = useA11y();
  return !reduceGlass && !reduceTransparency && !reduceMotion;
}

/** Focus of the enclosing screen; true when there is no navigator (plain unit tests). */
function useScreenFocused(): boolean {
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

import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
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

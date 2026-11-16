import { useEffect } from 'react';
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated';
import { useA11y } from '../a11y';

/** A 0..1 shared value that eases up from 0 in 600 ms, or is set directly under Reduce Motion. */
export function useFill(value: number) {
  const { reduceMotion } = useA11y();
  const fill = useSharedValue(reduceMotion ? value : 0);
  useEffect(() => {
    fill.value = reduceMotion
      ? value
      : withTiming(value, { duration: 600, easing: Easing.out(Easing.cubic) });
  }, [value, reduceMotion, fill]);
  return fill;
}

import { Platform } from 'react-native';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { useGlassOn } from '../a11y';

/** True on iOS 26+, where the system draws Liquid Glass. */
export function liquidGlassAvailable(): boolean {
  return Platform.OS === 'ios' && isLiquidGlassAvailable();
}

/** Liquid Glass is available and the user has not reduced glass. */
export function useLiquidGlass(): boolean {
  const glassOn = useGlassOn();
  return liquidGlassAvailable() && glassOn;
}

import { useEffect } from 'react';
import { Appearance } from 'react-native';
import { useThemeSettings } from './settings';

/**
 * Pushes the in-app Mode to UIKit/Material so the system tab bar, SwiftUI pickers
 * and the accessory draw in the same scheme as our tokens. 'system' hands control back.
 */
export function useAppearanceSync() {
  const appearance = useThemeSettings((s) => s.appearance);
  useEffect(() => {
    if (typeof Appearance.setColorScheme !== 'function') return;
    Appearance.setColorScheme(appearance === 'system' ? 'unspecified' : appearance);
  }, [appearance]);
}

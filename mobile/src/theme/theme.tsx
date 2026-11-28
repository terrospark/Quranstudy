import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { palette, type Jariya } from './palettes';
import { accentHex } from './accents';
import { useLook } from './look';
import * as accessibility from '../ui/a11y';
import { type, typeForAccessibility, type AccessibleTypeTokens } from './type';

const useAccessibilityPrefs = (accessibility as Partial<typeof accessibility>).useAccessibilityPrefs
  ?? (() => ({ boldText: false, increaseContrast: false }));

export function useJariya(): Jariya & { fonts: AccessibleTypeTokens } {
  const system = useColorScheme();
  const family = useLook('family');
  const appearance = useLook('appearance');
  const accent = accentHex(useLook('accent'));
  const { boldText, increaseContrast } = useAccessibilityPrefs();
  const dark = appearance === 'system' ? system !== 'light' : appearance === 'dark';
  const colors = palette(family, dark, increaseContrast, accent);
  const fonts = typeForAccessibility(boldText);
  return useMemo(() => ({ ...colors, fonts }), [colors, fonts]);
}

export function ThemeStatusBar() {
  const { dark } = useJariya();
  return <StatusBar style={dark ? 'light' : 'dark'} />;
}

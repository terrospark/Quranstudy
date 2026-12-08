import { StatusBar } from 'expo-status-bar';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { palette, type Jariya } from './palettes';
import { accentHex } from './accents';
import { useLook } from './look';
import * as accessibility from '../ui/a11y';
import { type, typeForAccessibility, type AccessibleTypeTokens } from './type';

const useAccessibilityPrefs = (accessibility as Partial<typeof accessibility>).useAccessibilityPrefs
  ?? (() => ({ boldText: false, increaseContrast: false }));

/**
 * Forces light or dark for one part of the app, keeping the Learner's theme family and accent.
 * The Study reader uses it so a light reading page (Paper, High contrast) never sits under
 * controls drawn in the dark theme, or the reverse.
 */
const SchemeOverride = createContext<boolean | null>(null);

export function JariyaScheme({ dark, children }: { dark: boolean | null; children: ReactNode }) {
  return <SchemeOverride.Provider value={dark}>{children}</SchemeOverride.Provider>;
}

export function useJariya(): Jariya & { fonts: AccessibleTypeTokens } {
  const forced = useContext(SchemeOverride);
  const system = useColorScheme();
  const family = useLook('family');
  const appearance = useLook('appearance');
  const accent = accentHex(useLook('accent'));
  const { boldText, increaseContrast } = useAccessibilityPrefs();
  const dark = forced ?? (appearance === 'system' ? system !== 'light' : appearance === 'dark');
  const colors = palette(family, dark, increaseContrast, accent);
  const fonts = typeForAccessibility(boldText);
  return useMemo(() => ({ ...colors, fonts }), [colors, fonts]);
}

export function ThemeStatusBar() {
  const { dark } = useJariya();
  return <StatusBar style={dark ? 'light' : 'dark'} />;
}

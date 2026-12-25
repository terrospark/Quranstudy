import { StatusBar } from 'expo-status-bar';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Platform } from 'react-native';

type BarStyle = 'light' | 'dark';
type ScreenNavigation = { setOptions: (options: { statusBarStyle: BarStyle }) => void };

const ScreenNavigationContext = createContext<ScreenNavigation | null>(null);

/** Hands a screen of the root stack its own navigation, for ScreenStatusBar. */
export function StatusBarScreen({ navigation, children }: { navigation: ScreenNavigation; children: ReactNode }) {
  return <ScreenNavigationContext.Provider value={navigation}>{children}</ScreenNavigationContext.Provider>;
}

/**
 * The root stack's status bar option. On an iPhone the native stack answers for the bar, not the
 * StatusBar component, and with no style of its own it follows the phone's light or dark mode
 * instead of Jariya's: a white clock on a light page.
 */
export function stackStatusBar(dark: boolean): { statusBarStyle?: BarStyle } {
  return Platform.OS === 'ios' ? { statusBarStyle: dark ? 'light' : 'dark' } : {};
}

/** A screen's own status bar, where it differs from the theme's (a dark cover, a Mushaf page). */
export function ScreenStatusBar({ style, hidden, animated }: { style: BarStyle; hidden?: boolean; animated?: boolean }) {
  const navigation = useContext(ScreenNavigationContext);
  useEffect(() => {
    if (Platform.OS === 'ios') navigation?.setOptions({ statusBarStyle: style });
  }, [navigation, style]);
  return <StatusBar style={style} hidden={hidden} animated={animated} />;
}

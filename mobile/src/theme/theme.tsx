import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { palette, type Jariya } from './palettes';
import { useThemeSettings } from './settings';

export function useJariya(): Jariya {
  const system = useColorScheme();
  const family = useThemeSettings((s) => s.family);
  const appearance = useThemeSettings((s) => s.appearance);
  const dark = appearance === 'system' ? system !== 'light' : appearance === 'dark';
  return palette(family, dark);
}

export function ThemeStatusBar() {
  const { dark } = useJariya();
  return <StatusBar style={dark ? 'light' : 'dark'} />;
}

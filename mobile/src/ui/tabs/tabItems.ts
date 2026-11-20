import type { MaterialIcon as MaterialIconProps } from 'expo-router/native-tabs';
import type { SFSymbol } from 'sf-symbols-typescript';
import { copy } from '../../copy';
import type { IconName } from '../icons';

/** A Material icon name, as Android's native bar takes it. */
type MaterialIcon = Extract<MaterialIconProps['md'], string>;

/** One tab, as both bars draw it: the native bar on phones, the tablet bar on iPad. */
export interface TabItem {
  name: 'today' | 'read' | 'journey' | 'memorize' | 'settings';
  label: string;
  sf: SFSymbol;
  sfSelected: SFSymbol;
  /** Material icon name for Android's native bar. */
  md: MaterialIcon;
  /** The SVG line icon where SF Symbols are not available. */
  icon: IconName;
}

export const TAB_ITEMS: readonly TabItem[] = [
  { name: 'today', label: 'Today', sf: 'sun.max', sfSelected: 'sun.max.fill', md: 'light_mode', icon: 'sun' },
  { name: 'read', label: 'Read', sf: 'book', sfSelected: 'book.fill', md: 'menu_book', icon: 'book' },
  { name: 'journey', label: 'Journey', sf: 'chart.line.uptrend.xyaxis', sfSelected: 'chart.line.uptrend.xyaxis', md: 'monitoring', icon: 'journey' },
  { name: 'memorize', label: 'Practice', sf: 'dumbbell', sfSelected: 'dumbbell.fill', md: 'fitness_center', icon: 'dumbbell' },
  { name: 'settings', label: 'Settings', sf: 'gearshape', sfSelected: 'gearshape.fill', md: 'settings', icon: 'gear' },
];

export const SEARCH_TAB = { name: 'search', label: copy.search, sf: 'magnifyingglass', md: 'search', icon: 'search' } as const;

/** The tablet bar's height (the phone bar's, so the two match) and its gap above the bottom safe area. */
export const TABLET_BAR_HEIGHT = 56;
export const TABLET_BAR_GAP = 12;

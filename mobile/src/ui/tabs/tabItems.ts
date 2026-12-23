import type { MaterialIcon as MaterialIconProps } from 'expo-router/native-tabs';
import type { SFSymbol } from 'sf-symbols-typescript';
import { copy } from '../../copy';
import type { IconName } from '../icons';

/** A Material icon name, as Android's native bar takes it. */
type MaterialIcon = Extract<MaterialIconProps['md'], string>;

/** One tab, as both bars draw it: the native bar on phones, the tablet bar on iPad. */
export interface TabItem {
  name: 'today' | 'read' | 'learn' | 'memorize';
  label: string;
  sf: SFSymbol;
  sfSelected: SFSymbol;
  /** Material icon name for Android's native bar. */
  md: MaterialIcon;
  /** The SVG line icon where SF Symbols are not available. */
  icon: IconName;
}

export const TAB_ITEMS: readonly TabItem[] = [
  { name: 'today', get label() { return copy.tabToday; }, sf: 'sun.max', sfSelected: 'sun.max.fill', md: 'light_mode', icon: 'sun' },
  { name: 'read', get label() { return copy.tabRead; }, sf: 'book', sfSelected: 'book.fill', md: 'menu_book', icon: 'book' },
  { name: 'learn', get label() { return copy.tabLearn; }, sf: 'graduationcap', sfSelected: 'graduationcap.fill', md: 'school', icon: 'language' },
  { name: 'memorize', get label() { return copy.tabMemorize; }, sf: 'mic', sfSelected: 'mic.fill', md: 'mic', icon: 'mic' },
];

/** Search, the last tab. On the system bar it takes the search role, which iOS draws as its own round button. */
export const SEARCH_TAB = { name: 'search', get label() { return copy.search; }, sf: 'magnifyingglass', sfSelected: 'magnifyingglass', md: 'search', icon: 'search' } as const;

/** Every tab the bar draws, Search included. */
export const TAB_COUNT = TAB_ITEMS.length + 1;

/** Routes that stay in the tab navigator, so links to them still open, but have no tab. */
export const HIDDEN_TABS: readonly 'journey'[] = ['journey'];

/** The prototype's bar: 68 high, so each tab gets a 52-high capsule with 8 around it. */
export const FLOATING_BAR_HEIGHT = 68;
export const FLOATING_BAR_GAP = 12;

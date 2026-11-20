import type { MaterialIcon as MaterialIconProps } from 'expo-router/native-tabs';
import type { SFSymbol } from 'sf-symbols-typescript';
import { copy } from '../../copy';
import type { IconName } from '../icons';
import { dayBand } from '../../theme/palettes';

/** A Material icon name, as Android's native bar takes it. */
type MaterialIcon = Extract<MaterialIconProps['md'], string>;

export type TabName = 'today' | 'read' | 'memorize';

/** One tab, as both bars draw it: the native bar on phones, the tablet bar on iPad. */
export interface TabItem {
  name: TabName;
  label: string;
  sf: SFSymbol;
  sfSelected: SFSymbol;
  /** Material icon name for Android's native bar. */
  md: MaterialIcon;
  /** The SVG line icon where SF Symbols are not available. */
  icon: IconName;
  badge?: number;
}

/** Time-of-day contextual icons for the Today tab (afterFajr -> midday -> maghrib -> night). */
export function getTodayIcons(date = new Date()): { sf: SFSymbol; sfSelected: SFSymbol; md: MaterialIcon } {
  const band = dayBand(date);
  switch (band) {
    case 'afterFajr':
      return { sf: 'sunrise', sfSelected: 'sunrise.fill', md: 'wb_twilight' };
    case 'midday':
      return { sf: 'sun.max', sfSelected: 'sun.max.fill', md: 'light_mode' };
    case 'maghrib':
      return { sf: 'sunset', sfSelected: 'sunset.fill', md: 'wb_twilight' };
    case 'night':
    default:
      return { sf: 'moon.stars', sfSelected: 'moon.stars.fill', md: 'bedtime' };
  }
}

/** Returns live tabs with time-of-day icon on Today and review counter badge on Hifz. */
export function getLiveTabItems(date = new Date(), dueReviewsCount = 0): readonly TabItem[] {
  const todayIcons = getTodayIcons(date);
  return [
    {
      name: 'today',
      label: 'Today',
      sf: todayIcons.sf,
      sfSelected: todayIcons.sfSelected,
      md: todayIcons.md,
      icon: 'sun',
    },
    {
      name: 'read',
      label: 'Mushaf',
      sf: 'book.pages',
      sfSelected: 'book.pages.fill',
      md: 'menu_book',
      icon: 'book',
    },
    {
      name: 'memorize',
      label: 'Hifz',
      sf: 'text.book.closed',
      sfSelected: 'text.book.closed.fill',
      md: 'auto_stories',
      icon: 'book',
      badge: dueReviewsCount > 0 ? dueReviewsCount : undefined,
    },
  ];
}

export const TAB_ITEMS: readonly TabItem[] = getLiveTabItems();

export const SEARCH_TAB = { name: 'search', label: copy.search, sf: 'magnifyingglass', md: 'search', icon: 'search' } as const;

/** The tablet bar's height and gap above the bottom safe area. */
export const TABLET_BAR_HEIGHT = 56;
export const TABLET_BAR_GAP = 12;

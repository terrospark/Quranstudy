import { I18nManager } from 'react-native';

/**
 * Point the native layout at a direction. React Native only flips the layout after a restart, so
 * `needsRestart` says whether the app must reload before the new direction shows.
 */
export function setLayoutDirection(rtl: boolean): { needsRestart: boolean } {
  // On Android a layout is RTL when forced, or when allowed and the device language is RTL, so an
  // LTR choice must also stop allowing RTL or an Arabic-locale phone would stay mirrored.
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return { needsRestart: I18nManager.isRTL !== rtl };
}

/** Whether the layout on screen now runs right to left. */
export const isRtlLayout = (): boolean => I18nManager.isRTL;

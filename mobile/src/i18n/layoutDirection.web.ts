/**
 * Web: the page's `dir` sets the direction and takes effect at once, so no restart is ever needed.
 * (react-native-web's I18nManager has no `isRTL`, and Alert does nothing in a browser.)
 */
export function setLayoutDirection(rtl: boolean): { needsRestart: boolean } {
  if (typeof document !== 'undefined') document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  return { needsRestart: false };
}

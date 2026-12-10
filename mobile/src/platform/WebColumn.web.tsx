import { useEffect, useState, type ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { isRtl } from '../i18n/language';
import type { LanguageCode } from '../i18n/generated/catalog';
import { ContentWidth } from '../ui/primitives/contentWidth';

/** From this window width the app sits in a centred column instead of stretching edge to edge. */
const COLUMN_FROM = 1024;
const COLUMN_MAX = 760;

/**
 * On a wide browser window, a centred column no wider than a large phone or small tablet. Screens
 * size themselves from useContentDimensions/useLayout, which read the column's measured width here,
 * so nothing is laid out for the full window and pushed off the column's edges.
 */
export function WebColumn({ children }: { children: ReactNode }) {
  const { width: windowWidth } = useWindowDimensions();
  const target = windowWidth >= COLUMN_FROM ? Math.min(COLUMN_MAX, windowWidth) : windowWidth;
  const [measured, setMeasured] = useState<number | null>(null);
  // A measured width only counts while it belongs to the current window size.
  const width = measured != null && measured <= target ? measured : target;
  useEffect(() => setMeasured(null), [target]);
  return (
    <ContentWidth.Provider value={width}>
      <View
        style={{ flex: 1, width: '100%', maxWidth: target, alignSelf: 'center' }}
        onLayout={(e) => setMeasured(Math.round(e.nativeEvent.layout.width))}
      >
        {children}
      </View>
    </ContentWidth.Provider>
  );
}

/** Keeps `<html lang dir>` on the Interface Language, for screen readers, hyphenation and layout direction. */
export function useDocumentLanguage(code: string): void {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.lang = code;
    root.dir = isRtl(code as LanguageCode) ? 'rtl' : 'ltr';
  }, [code]);
}

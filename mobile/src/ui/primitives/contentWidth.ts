import { createContext, useContext } from 'react';
import { useWindowDimensions, type ScaledSize } from 'react-native';

/**
 * The width the app actually has to lay out in. On phones and tablets that is the window, so this
 * stays null. In a wide browser window the app sits in a centred column (src/platform/WebColumn.web.tsx),
 * which provides the column's measured width here.
 */
export const ContentWidth = createContext<number | null>(null);

/** Like useWindowDimensions, but `width` is the content column's width when there is one. */
export function useContentDimensions(): ScaledSize {
  const window = useWindowDimensions();
  const column = useContext(ContentWidth);
  return column == null ? window : { ...window, width: column };
}

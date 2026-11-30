import { createContext, useContext, type ReactNode } from 'react';
import { type Look, useThemeSettings } from './settings';

const LookContext = createContext<Look | null>(null);

/**
 * Draws its children in a look that is not saved yet: the Customise screen's preview. Everything
 * inside that reads the theme, the accent or the glass level through useLook sees the draft.
 */
export function LookPreview({ look, children }: { look: Look; children: ReactNode }) {
  return <LookContext.Provider value={look}>{children}</LookContext.Provider>;
}

/** True inside LookPreview. */
export const useInLookPreview = () => useContext(LookContext) !== null;

/** One appearance choice: the preview's draft inside LookPreview, the saved setting everywhere else. */
export function useLook<K extends keyof Look>(key: K): Look[K] {
  const draft = useContext(LookContext);
  const saved = useThemeSettings((s) => s[key]);
  return draft ? draft[key] : saved;
}

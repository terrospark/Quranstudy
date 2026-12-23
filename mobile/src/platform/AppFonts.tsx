import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';
import { fonts } from '../theme/fonts';

export interface AppFonts {
  /** The first screen can be drawn. */
  first: boolean;
  /** Every bundled face is in, so any screen can be drawn. */
  all: boolean;
}

/** On a phone the fonts are in the app, so they all arrive together. The web twin fetches them in two steps. */
export function useAppFonts(): AppFonts {
  const [loaded, error] = useFonts(fonts);
  const ready = loaded || !!error;
  return { first: ready, all: ready };
}

/** Holds a screen until its faces are in. Nothing to hold on a phone. */
export function HoldForFonts({ children }: { name: string; print?: string; children: ReactNode }) {
  return <>{children}</>;
}

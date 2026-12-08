import { useShallow } from 'zustand/react/shallow';

import { useMemo } from 'react';

import { useJariya } from '../../theme/theme';
import { readingStyleColors } from '../../theme/readingStyles';
import type { Jariya } from '../../theme/palettes';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import { useReaderSettings, type ReaderSettings } from './readerSettings';

/**
 * How the reader's text looks and behaves, as the Learner set it.
 * A tile reads this itself, so callers pass it only what identifies the ayah.
 */
export type ReaderAppearance = Pick<
  ReaderSettings,
  | 'fontScale'
  | 'translationScale'
  | 'script'
  | 'tajweed'
  | 'mushafGlyphs'
  | 'readerStyle'
  | 'highlightStyle'
  | 'showTranslation'
  | 'showWordMeanings'
  | 'showTransliteration'
  | 'recallMode'
  | 'recallHide'
  | 'pronounceOnTap'
>;

export function readerAppearance(s: ReaderSettings): ReaderAppearance {
  return {
    fontScale: s.fontScale,
    translationScale: s.translationScale,
    script: s.script,
    tajweed: s.tajweed,
    mushafGlyphs: s.mushafGlyphs,
    readerStyle: s.readerStyle,
    highlightStyle: s.highlightStyle,
    showTranslation: s.showTranslation,
    showWordMeanings: s.showWordMeanings,
    showTransliteration: s.showTransliteration,
    recallMode: s.recallMode,
    recallHide: s.recallHide,
    pronounceOnTap: s.pronounceOnTap,
  };
}

/** Re-renders only when one of these settings changes. */
export function useReaderAppearance(): ReaderAppearance {
  return useReaderSettings(useShallow(readerAppearance));
}

/** The inks of the reading style: what the words, their glosses and their sounds are written in. */
export interface ReaderInks {
  /** Arabic and headings. */
  text: string;
  /** Glosses and quiet marks. */
  muted: string;
  /** How a word sounds, the ring and the play mark. */
  accent: string;
  /** The page the words sit on. */
  background: string;
  ringTrack: string;
}

export function readerInks(j: Jariya, readerStyle: TafsirReadingStyle): ReaderInks {
  const c = readingStyleColors(readerStyle, j);
  const classic = readerStyle === 'classic';
  return {
    text: classic ? j.ink : c.text,
    muted: classic ? j.soft : c.text,
    accent: c.accent,
    background: c.background,
    ringTrack: c.ringTrack,
  };
}

/** The same object until the theme or the reading style changes. */
export function useReaderInks(): ReaderInks {
  const j = useJariya();
  const readerStyle = useReaderSettings((s) => s.readerStyle);
  return useMemo(() => readerInks(j, readerStyle), [j, readerStyle]);
}

import { useMemo } from 'react';
import type { TextStyle } from 'react-native';
import { blend, withAlpha } from '../../theme/contrast';
import type { TafsirReadingStyle } from '../../theme/readingStyles';
import type { Jariya } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { GLOW_HEX, markStyle, verseHighlight, type MarkColour } from './highlight';
import type { Glow } from './glowText';
import { MUSHAF_HIGHLIGHT_COLOURS, type MushafHighlightColour } from './mushafHighlights';
import { useReaderSettings, type GlowColour, type HighlightStyle } from './readerSettings';

/**
 * How a word of the Quran is painted in every Reading Layout: which colours a page works with, and
 * what a word wears when it is recited, selected or marked by hand. The layouts keep their own
 * geometry and text; the colours and their order of precedence live here.
 */

export type Highlight = ReturnType<typeof verseHighlight>;
export type WordMark = ReturnType<typeof markStyle>['word'];
export type WordMarkStyles = Record<MushafHighlightColour, WordMark>;

/**
 * Where the words sit: a word-by-word tile takes the reader's page style, while a printed page
 * (Mushaf, Free roam) has its own paper and always follows along in the classic colours.
 */
export type WordSurface = 'tile' | 'page';

export interface WordPalette {
  /** Follow-along colours: the recited word and ayah. */
  hl: Highlight;
  /** A word or ayah marked in the Glow colour. */
  mark: ReturnType<typeof markStyle>;
  /** A word marked with one of the highlighter colours. */
  markStyles: WordMarkStyles;
}

export function wordPalette(
  j: Jariya,
  opts: { surface: WordSurface; readerStyle: TafsirReadingStyle; highlightStyle: HighlightStyle; glowColour: GlowColour },
): WordPalette {
  const { surface, readerStyle, highlightStyle, glowColour } = opts;
  return {
    hl: verseHighlight(j, surface === 'page' ? 'classic' : readerStyle, highlightStyle, glowColour),
    mark: markStyle(j, readerStyle, glowColour),
    markStyles: Object.fromEntries(
      MUSHAF_HIGHLIGHT_COLOURS.map((c) => [c, markStyle(j, readerStyle, c).word]),
    ) as WordMarkStyles,
  };
}

/** The palette for a surface, stable across renders so memoised words keep the same props. */
export function useWordPalette(surface: WordSurface, readerStyle: TafsirReadingStyle, highlightStyle: HighlightStyle): WordPalette {
  const j = useJariya();
  const glowColour = useReaderSettings((s) => s.glowColour);
  return useMemo(
    () => wordPalette(j, { surface, readerStyle, highlightStyle, glowColour }),
    [j, surface, readerStyle, highlightStyle, glowColour],
  );
}

const KNOWN_TINT = 'rgba(16, 163, 107, 0.08)';
const LENS_LEARNING_TINT = 'rgba(59, 130, 246, 0.10)';
const LENS_ESTABLISHED_TINT = 'rgba(202, 160, 72, 0.12)';

/**
 * 4-Level Fading Comprehension Lens tint when opt-in Comprehension Lens is active (ADR 0008):
 * 0 (unseen) -> subtle neutral, 1 (learning) -> soft lapis tint,
 * 2 (established) -> warm gold ambient tint, 3 (mastered) -> transparent (pure Mushaf ink).
 */
export function comprehensionLensBackground(level: 0 | 1 | 2 | 3): string {
  if (level === 1) return LENS_LEARNING_TINT;
  if (level === 2) return LENS_ESTABLISHED_TINT;
  return 'transparent';
}

/** A word-by-word cell's fill. The recited (or just tapped) word wins, then a root thread, then a known word. */
export function tileWordBackground(hl: Highlight, state: { lit: boolean; threadTint: string | null; known: boolean }): string {
  if (state.lit) return hl.word;
  if (state.threadTint) return state.threadTint;
  return state.known ? KNOWN_TINT : hl.clear;
}

/**
 * A printed word's fill. A highlighter colour wins, then a Glow-colour mark, then the recited word's
 * box, then the band of the ayah the reader opened at.
 */
export function pageWordBackground(
  hl: Highlight,
  highlightStyle: HighlightStyle,
  state: { highlight?: MarkColour; preview?: boolean; mark?: WordMark; active: boolean; startingVerse: boolean },
): string {
  if (state.highlight) return withAlpha(GLOW_HEX[state.highlight], state.preview ? 0.34 : 0.22);
  if (state.mark?.backgroundColor) return state.mark.backgroundColor;
  if (state.active && highlightStyle === 'box') return hl.word;
  return state.startingVerse ? hl.band : 'transparent';
}

/**
 * What a tajweed letter's colour is worked out against: the fill actually behind it, and how far it
 * leans towards the glow. A lit word leans furthest so the rule colours stay legible on the tint.
 */
export function tajweedGround(
  page: string,
  state: { fill: string | null | undefined; lit: boolean; marked: boolean; markMix?: number },
): { background: string; mix: number } {
  const fill = state.fill && state.fill !== 'transparent' ? state.fill : null;
  return {
    background: fill ? blend(fill, page) : page,
    mix: state.lit ? 0.36 : state.marked ? state.markMix ?? 0.3 : 0.18,
  };
}

/** What the Recited ayah wears in reflowed Free roam: a filled box, or a soft band with glowing letters. */
export interface RecitedPaint {
  background: string;
  glow: Glow | null;
  accent: string;
}

export function recitedPaint(hl: Highlight, highlightStyle: HighlightStyle): RecitedPaint {
  return {
    background: highlightStyle === 'box' ? hl.word : withAlpha(hl.accent, 0.14),
    glow: highlightStyle === 'glow' ? hl.glow : null,
    accent: hl.accent,
  };
}

/** The halo alone, for text that keeps its own colour. */
export function haloStyle(glow: Glow): TextStyle {
  return { textShadowColor: glow.textShadowColor, textShadowRadius: glow.textShadowRadius, textShadowOffset: glow.textShadowOffset };
}

/** The saved marks, then the selection over them, then the Recited ayah over everything. */
export function litAyahs<C extends string>(
  saved: Readonly<Record<string, C>>,
  selected: string | null,
  selectedColour: C,
  recited: string | null,
  recitedColour: C,
): Readonly<Record<string, C>> {
  if (!selected && !recited) return saved;
  return { ...saved, ...(selected ? { [selected]: selectedColour } : {}), ...(recited ? { [recited]: recitedColour } : {}) };
}

/** The highlighter colour the Recited ayah is washed in on the printed page: the Glow colour, gold for the style's accent. */
export function recitedMark(glow: GlowColour): Exclude<GlowColour, 'accent'> {
  return glow === 'accent' ? 'gold' : glow;
}

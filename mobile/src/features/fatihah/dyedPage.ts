import type { Verse } from '../../api/types';
import type { JourneyAyahState } from '../../api/teacher';
import { blend, contrast, withAlpha } from '../../theme/contrast';
import { uthmanicHafsText } from '../reader/uthmanicHafsText';

/**
 * "Shafin Rini", the Dyed Page: the first page of the Mushaf, and each ayah the Learner has
 * understood is dyed into it, the way the Kano dye pits deepen cloth dip by dip. Pure: no React.
 *
 * The Quran text is the resist. It is drawn from Quran Foundation data exactly as it comes (QCF V2
 * glyphs, or Uthmani text in the fallback face), always in the page's ink, and never moves. Only
 * the ground behind a word is dyed, and a word belongs to the ayah whose verse it came in.
 */

/** Neutral: progress unknown (a guest, or the journey failed to load), so the page claims nothing. */
export type DyeState = JourneyAyahState | 'neutral';

export interface DyedWord {
  key: string;
  location: string;
  /** The ayah this word belongs to, from the verse that carried it ("1:3"). */
  verseKey: string;
  /** QCF V2 page-1 glyph(s); null when the API left it out. */
  glyph: string | null;
  /** The same word for the UthmanicHafs fallback face. */
  text: string;
  /** Plain Uthmani text, for screen readers. */
  arabic: string;
  /** The ayah-end medallion: dyed with its ayah, never pressable, hidden from screen readers. */
  marker: boolean;
  gloss: string | null;
}

export interface DyedLine {
  key: string;
  lineNumber: number;
  words: DyedWord[];
}

export interface DyedPage {
  lines: DyedLine[];
  /** The ayat on the page, in order, with their Quran Foundation translation (null if missing). */
  ayahs: { verseKey: string; verse: number; translation: string | null }[];
  /** Every token carries a QCF glyph, so the page font can draw all of it. */
  hasGlyphs: boolean;
}

/** Lays page 1 out by its printed lines. Words keep the Mushaf's own order and line breaks. */
export function buildDyedPage(verses: readonly Verse[]): DyedPage {
  const byLine = new Map<number, DyedWord[]>();
  const ayahs: DyedPage['ayahs'] = [];
  let hasGlyphs = true;

  const ordered = [...verses].sort((a, b) => a.verseNumber - b.verseNumber);
  for (const verse of ordered) {
    let onPage = false;
    const words = [...verse.words].sort((a, b) => a.position - b.position);
    for (const w of words) {
      if (w.pageNumber !== 1) continue;
      onPage = true;
      const marker = w.charType === 'end';
      const glyph = w.codeV2?.trim() ? w.codeV2.trim() : null;
      if (!glyph) hasGlyphs = false;
      const line = byLine.get(w.lineNumber) ?? [];
      line.push({
        key: `${w.location}:${w.charType}`,
        location: w.location,
        verseKey: verse.verseKey,
        glyph,
        text: uthmanicHafsText(w.textUthmani, marker),
        arabic: w.textUthmani,
        marker,
        gloss: marker ? null : w.translation?.text?.trim() || null,
      });
      byLine.set(w.lineNumber, line);
    }
    if (onPage) {
      ayahs.push({
        verseKey: verse.verseKey,
        verse: verse.verseNumber,
        translation: verse.translations?.[0]?.text?.trim() || null,
      });
    }
  }

  const lines = [...byLine.entries()]
    .sort(([a], [b]) => a - b)
    .map(([lineNumber, words]) => ({ key: `line-${lineNumber}`, lineNumber, words }));
  return { lines, ayahs, hasGlyphs: hasGlyphs && lines.length > 0 };
}

/** The dye state of each ayah, from the journey. Without a journey, every ayah is neutral. */
export function dyeStates(
  journey: { ayahs: { verseKey: string; state: JourneyAyahState }[] } | null | undefined,
): Map<string, DyeState> {
  const map = new Map<string, DyeState>();
  for (const a of journey?.ayahs ?? []) map.set(a.verseKey, a.state);
  return map;
}

export interface DyeColors {
  /** The settled dye of a done ayah, as rgba over the page. */
  done: string;
  /** The wet, greener dye just out of the pit, the start of the settling animation. */
  wet: string;
  /** The faint ground under the ayah being learned now. */
  current: string;
  /** The knots and the wet edge in the margin. */
  thread: string;
  /** Opacity of the done dye, kept for the animation. */
  doneAlpha: number;
}

/** Ink on dyed ground never drops below this (WCAG AAA for text); never below the plain page either. */
export const MIN_INK_CONTRAST = 7;

/**
 * The largest dye opacity, from `want` down, that keeps `ink` readable on `ground` dyed with
 * `dye`: at least {@link MIN_INK_CONTRAST}, or the plain page's own contrast if that is lower.
 */
export function safeDyeAlpha(ink: string, ground: string, dye: string, want: number): number {
  const floor = Math.min(MIN_INK_CONTRAST, contrast(ink, ground));
  for (let a = want; a > 0; a = Math.round((a - 0.01) * 100) / 100) {
    if (contrast(ink, blend(withAlpha(dye, a), ground)) >= floor) return a;
  }
  return 0;
}

/** Kano indigo: deep on a light page, lifted on a dark one so it still reads as dye. */
const INDIGO = { light: '#2B3F8C', dark: '#6F86D6' };
/** Fresh indigo is green before the air settles it. */
const WET = { light: '#2E7D6B', dark: '#5FB39F' };

export function dyeColors(j: { ink: string; card: string; dark: boolean; highContrast: boolean }): DyeColors {
  const indigo = j.dark ? INDIGO.dark : INDIGO.light;
  const wet = j.dark ? WET.dark : WET.light;
  const want = j.highContrast ? 0.16 : j.dark ? 0.34 : 0.28;
  const doneAlpha = safeDyeAlpha(j.ink, j.card, indigo, want);
  const wetAlpha = safeDyeAlpha(j.ink, j.card, wet, doneAlpha);
  const currentAlpha = Math.min(doneAlpha, j.highContrast ? 0.06 : 0.1);
  return {
    done: withAlpha(indigo, doneAlpha),
    wet: withAlpha(wet, wetAlpha),
    current: withAlpha(indigo, currentAlpha),
    thread: indigo,
    doneAlpha,
  };
}

/** How many of the seven ayat are dyed. */
export function dyedCount(states: Map<string, DyeState>): number {
  let n = 0;
  for (const s of states.values()) if (s === 'done') n += 1;
  return n;
}

/**
 * Pure 604-Page Fading Comprehension Lens model (ADR 0008).
 * Generalizes LitMushafPage's 29-word Al-Fatihah prototype to all 604 Mushaf pages
 * using 4 progressive scaffolding fade levels:
 *   0 = unseen (muted ink; inline gloss + clitic split on tap)
 *   1 = learning (soft lapis underline; gloss hidden until tapped)
 *   2 = established (warm gold ambient tint; zero English clutter)
 *   3 = mastered (pure crisp unmodified Mushaf ink)
 */
import type { ComprehensionPageWord, FadingLevel } from '../../api/teacher';
import type { Verse } from '../../api/types';
import { uthmanicHafsText } from '../reader/uthmanicHafsText';

export interface LensWord {
  key: string;
  location: string;
  glyph: string | null;
  text: string;
  arabic: string;
  marker: boolean;
  gloss: string | null;
  lemma: string | null;
  root: string | null;
  wazn: string | null;
  clitics: Array<{ slot: string; tag: string; arabic: string }>;
  fadingLevel: FadingLevel;
}

export interface LensLine {
  key: string;
  lineNumber: number;
  words: LensWord[];
}

export interface LensPage {
  pageNumber: number;
  lines: LensLine[];
  knownCount: number;
  totalCount: number;
  hasGlyphs: boolean;
}

export function buildComprehensionPage(
  pageNumber: number,
  verses: readonly Verse[],
  serverWords: readonly ComprehensionPageWord[],
): LensPage {
  const byLoc = new Map(serverWords.map((w) => [w.location, w]));
  const byLine = new Map<number, LensWord[]>();
  let knownCount = 0;
  let totalCount = 0;
  let hasGlyphs = true;

  for (const v of verses) {
    for (const w of v.words ?? []) {
      const marker = w.charType === 'end';
      const lineNo = w.lineNumber ?? 1;
      const location = w.location || `${v.verseKey}:${w.position}`;
      const glyph = w.codeV2 ?? null;
      if (!glyph) hasGlyphs = false;
      const meta = byLoc.get(location);
      const fadingLevel: FadingLevel = meta?.fadingLevel ?? 0;

      if (!marker) {
        totalCount += 1;
        if (fadingLevel >= 2) knownCount += 1;
      }

      const item: LensWord = {
        key: `${location}:${w.position}`,
        location,
        glyph,
        text: uthmanicHafsText(w.textUthmani ?? ''),
        arabic: w.textUthmani ?? '',
        marker,
        // Meaning only from Quran Foundation's word-by-word data, never a stored copy.
        gloss: w.translation?.text ?? null,
        lemma: meta?.lemma ?? null,
        root: meta?.root ?? null,
        wazn: meta?.wazn ?? null,
        clitics: meta?.clitics ?? [],
        fadingLevel,
      };

      const arr = byLine.get(lineNo);
      if (arr) arr.push(item);
      else byLine.set(lineNo, [item]);
    }
  }

  const lines: LensLine[] = [...byLine.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([lineNumber, words]) => ({
      key: `p${pageNumber}-l${lineNumber}`,
      lineNumber,
      words,
    }));

  return { pageNumber, lines, knownCount, totalCount, hasGlyphs: hasGlyphs && totalCount > 0 };
}

import { useEffect } from 'react';
import type { Word } from '../../api/types';
import { ensureQcfFont, useQcfPageFont } from './qcfFont';
import type { Script } from './readerSettings';

/** What decides whether Study can draw a word in its printed Mushaf face. */
export interface StudyGlyphSettings {
  script: Script;
  tajweed: boolean;
  mushafGlyphs: boolean;
}

/**
 * Study draws a word in its QCF V2 page font only for Uthmani without Tajweed colours: the page
 * fonts are Madani outlines in a single colour. A word without a glyph code keeps the text face.
 */
export function studyGlyphWanted(word: Pick<Word, 'codeV2' | 'v2Page'> | undefined, s: StudyGlyphSettings): boolean {
  return Boolean(s.mushafGlyphs && s.script === 'uthmani' && !s.tajweed && word?.codeV2 && word.v2Page);
}

/**
 * The printed-page face and glyph for a Study word, or null while its page font loads (or when
 * the setting, script or Tajweed rules it out), so the caller draws the ordinary text meanwhile.
 */
export function useStudyGlyph(word: Pick<Word, 'codeV2' | 'v2Page'> | undefined, s: StudyGlyphSettings): { family: string; text: string } | null {
  const wanted = studyGlyphWanted(word, s);
  const family = useQcfPageFont(word?.v2Page ?? 0, wanted);
  return wanted && family ? { family, text: word!.codeV2! } : null;
}

/** Fetches the page fonts of words not yet shown, so a word does not change width as it is revealed. */
export function useLoadPageFonts(words: readonly { page?: number }[]) {
  const pages = [...new Set(words.map((w) => w.page))].join();
  useEffect(() => {
    for (const page of pages.split(',')) if (page) void ensureQcfFont(Number(page));
  }, [pages]);
}

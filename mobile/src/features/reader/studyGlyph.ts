import type { Word } from '../../api/types';
import { useWordFace } from './MushafFace';
import { qcfFontFamily } from './qcfFont';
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

/** A word's own glyph and page font, or its empty place while that is being fetched. */
export type StudyGlyph = { family: string; text: string; waiting?: false } | { waiting: true; slow: boolean; family?: undefined; text?: undefined };

/**
 * The printed-page face and glyph for a Study word, or null for the ordinary text (when the setting,
 * script or Tajweed rules it out, or its page font did not come in time). `waiting` means draw its
 * place and nothing else: the choice is made once, so a word on screen never changes face.
 */
export function useStudyGlyph(word: Pick<Word, 'codeV2' | 'v2Page'> | undefined, s: StudyGlyphSettings, wait?: number): StudyGlyph | null {
  const wanted = studyGlyphWanted(word, s);
  const { face, slow } = useWordFace(word, wanted, wait);
  if (!wanted || face === 'text') return null;
  return face === 'wait' ? { waiting: true, slow } : { family: qcfFontFamily(word!.v2Page!), text: word!.codeV2! };
}

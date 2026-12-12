import type { HifzProfile } from '../../api/types';

type ProfileChapter = HifzProfile['chapters'][number];

export interface LoomStrip {
  chapter: number;
  /** 0-1: how much of the surah is memorized, so how far the strip is woven. */
  woven: number;
  /** 0-1: how close the weave is, from the surah's memory strength. */
  tightness: number;
  /** A surah due for revision: its threads hang loose. */
  loose: boolean;
  verses: number;
}

const TIGHTNESS: Record<NonNullable<ProfileChapter['strength']>, number> = { firm: 1, steady: 0.6, revise: 0.25 };

/**
 * The memory loom (ADR 0017): one strip of cloth per surah being memorized, in mushaf order,
 * woven as far as the ayat memorized and as tight as the surah's strength.
 */
export function loomStrips(chapters: ProfileChapter[], versesOf: (chapter: number) => number): LoomStrip[] {
  return chapters
    .filter((c) => c.memorized + c.learning > 0)
    .map((c) => {
      const verses = versesOf(c.chapter);
      return {
        chapter: c.chapter,
        verses,
        woven: verses > 0 ? Math.min(1, c.memorized / verses) : 0,
        tightness: c.strength ? TIGHTNESS[c.strength] : 0.4,
        loose: c.strength === 'revise',
      };
    })
    .sort((a, b) => a.chapter - b.chapter);
}

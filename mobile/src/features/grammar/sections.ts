import { copy } from '../../copy';
import type { LessonPage } from './pages';

/** The parts of a lesson a Learner is told about. */
export type Part = 'words' | 'examples' | 'rules' | 'practice' | 'quran';

const PART: Record<LessonPage['kind'], Part | null> = {
  cover: null,
  look: 'words',
  words: 'words',
  listen: 'words',
  hear: 'words',
  family: 'words',
  example: 'examples',
  story: 'examples',
  teach: 'rules',
  ending: 'rules',
  notice: 'rules',
  note: 'rules',
  meet: 'practice',
  drill: 'practice',
  put: 'practice',
  correct: 'practice',
  quranWords: 'quran',
  ayah: 'quran',
  finish: null,
};

const NAME: Record<Part, () => string> = {
  words: () => copy.chapterWords,
  examples: () => copy.chapterExamples,
  rules: () => copy.noteOpen,
  practice: () => copy.routePractice,
  quran: () => copy.chapterPartQuran,
};

/** The name of the part a page belongs to; the cover and the last page belong to none. */
export function partName(kind: LessonPage['kind']): string | null {
  const part = PART[kind];
  return part ? NAME[part]() : null;
}

/** What the lesson holds, each part named once, in the order it is first met. */
export function partNames(pages: readonly LessonPage[]): string[] {
  return [...new Set(pages.flatMap((p) => partName(p.kind) ?? []))];
}

/**
 * Which stretch of the progress bar each page falls in. Pages of one part that follow each other share
 * a stretch; the cover joins the first and the last page joins the last, so no stretch is a single dot.
 */
export function stretches(pages: readonly LessonPage[]): number[] {
  let n = 0;
  let part: Part | null = null;
  return pages.map((p) => {
    const here = PART[p.kind];
    if (here && part && here !== part) n += 1;
    part = here ?? part;
    return n;
  });
}

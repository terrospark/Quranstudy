import { chapterFor, type ArEn } from './chapters';
import { endingFallFor } from './ending';
import { practiceFor, type Drill } from './practice';
import { listenRounds, type ListenRound } from './voice';

/**
 * A Route chapter as a book of pages (ADR 0020): one idea per page, turned one at a time.
 * Order: cover, each paragraph of the explanation, the ending card where the chapter has one,
 * the word tiles, a listening game where the words have voice clips, each example, each practice question, and the closing page with the sentence.
 */
export type LessonPage =
  | { kind: 'cover' }
  | { kind: 'teach'; text: string; n: number }
  | { kind: 'ending' }
  | { kind: 'words'; words: readonly ArEn[] }
  | { kind: 'listen'; rounds: readonly ListenRound[] }
  | { kind: 'example'; example: ArEn; n: number }
  | { kind: 'drill'; drill: Drill; n: number; of: number }
  | { kind: 'finish' };

export function lessonPages(waypointId: string): LessonPage[] {
  const chapter = chapterFor(waypointId);
  if (!chapter) return [];
  const drills = practiceFor(waypointId);
  const rounds = listenRounds(chapter.words);
  return [
    { kind: 'cover' },
    ...chapter.teach.map((text, n): LessonPage => ({ kind: 'teach', text, n })),
    ...(endingFallFor(waypointId) ? [{ kind: 'ending' } as const] : []),
    ...(chapter.words.length > 0 ? [{ kind: 'words', words: chapter.words } as const] : []),
    ...(rounds.length > 0 ? [{ kind: 'listen', rounds } as const] : []),
    ...chapter.examples.map((example, n): LessonPage => ({ kind: 'example', example, n })),
    ...drills.map((drill, n): LessonPage => ({ kind: 'drill', drill, n, of: drills.length })),
    { kind: 'finish' },
  ];
}

/** A stable id per page, for keys and test ids. */
export function pageId(p: LessonPage): string {
  switch (p.kind) {
    case 'teach':
      return `teach-${p.n}`;
    case 'example':
      return `example-${p.n}`;
    case 'drill':
      return `drill-${p.drill.id}`;
    default:
      return p.kind;
  }
}

/** One run of an explanation: Arabic (set in the Arabic font, in gold) or the English around it. */
export interface Run {
  text: string;
  ar: boolean;
  /** A sound written in English letters, such as the a of “ba”. Drawn as a tile, never as a word of the sentence. */
  sound?: boolean;
}

// A sound is written between braces in the lesson text: 'the vowel {a}'.
const SOUND = /\{([^{}]+)\}/g;

/** The text as it is read aloud or searched: the braces around sounds are not part of it. */
export const plain = (text: string) => text.replace(SOUND, '$1');

function english(text: string): Run[] {
  const runs: Run[] = [];
  let at = 0;
  for (const m of text.matchAll(SOUND)) {
    const start = m.index ?? 0;
    if (start > at) runs.push({ text: text.slice(at, start), ar: false });
    runs.push({ text: m[1], ar: false, sound: true });
    at = start + m[0].length;
  }
  if (at < text.length) runs.push({ text: text.slice(at), ar: false });
  return runs;
}

// An Arabic word with its marks, and the spaces and Arabic punctuation inside an Arabic phrase.
const ARABIC = /[؀-ۿݐ-ݿ]+(?:[\s،؟]+[؀-ۿݐ-ݿ]+)*[،؟]?/gu;

/** Splits an explanation into Arabic runs, sounds and the English around them, in order. */
export function splitRuns(text: string): Run[] {
  const runs: Run[] = [];
  let at = 0;
  for (const m of text.matchAll(ARABIC)) {
    const start = m.index ?? 0;
    if (start > at) runs.push(...english(text.slice(at, start)));
    runs.push({ text: m[0], ar: true });
    at = start + m[0].length;
  }
  if (at < text.length) runs.push(...english(text.slice(at)));
  return runs;
}

/** Where a swipe or a tap on a bead lands: always a real page. */
export const clampPage = (i: number, count: number) => Math.max(0, Math.min(count - 1, i));

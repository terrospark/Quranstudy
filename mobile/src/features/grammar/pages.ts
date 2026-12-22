import { ayahOf, type AyahOf } from './ayahOf';
import { chapterFor, type ArEn } from './chapters';
import { correctionFor, type Correction } from './correct';
import { endingFallFor } from './ending';
import { NOTICE, type Notice } from './content/notice';
import { pictureFor } from './content/pictures';
import { familyOf, type WordFamily } from './family';
import { buildFrom, spellFrom, type PutBack } from './forms';
import { practiceFor, type Drill } from './practice';
import { QUESTION_PLACE } from './questionPlace';
import { quranWordsOf } from './quranWords';
import { mixed, seedOf } from './shuffle';
import { hearRounds, type HearRound } from './soundPairs';
import { storyOf } from './story';
import { listenRounds, type ListenRound } from './voice';

/** A sentence met before it is explained: the Learner guesses, and nothing is marked wrong. */
export interface Meeting {
  ar: string;
  options: readonly string[];
  answer: number;
}

/**
 * A rung as a book of pages (ADR 0020, ADR 0029), turned one at a time. Level 1 has an order of its
 * own (ADR 0030, `readerPages`); everywhere else each idea is followed at once by the questions that
 * test it.
 * Order: cover, the words, a sentence to guess at, each idea with its questions, the ending card
 * where the rung has one, a listening game, two close sounds to tell apart in the Ground, the
 * examples, the words of one root side by side where a family is complete, a sentence to put back
 * together, a word to spell, a student's line to correct, the questions left over and those from
 * older rungs, two lines of the family story, a word or two the Quran repeats, a real ayah to find
 * the idea in, and the closing page.
 */
export type LessonPage =
  | { kind: 'cover' }
  | { kind: 'meet'; meeting: Meeting }
  | { kind: 'look'; words: readonly ArEn[]; n: number; of: number }
  | { kind: 'notice'; notice: Notice }
  | { kind: 'note' }
  | { kind: 'teach'; text: string; n: number }
  | { kind: 'ending' }
  | { kind: 'words'; words: readonly ArEn[] }
  | { kind: 'listen'; rounds: readonly ListenRound[] }
  | { kind: 'hear'; rounds: readonly HearRound[] }
  | { kind: 'example'; example: ArEn; n: number }
  | { kind: 'family'; family: WordFamily }
  | { kind: 'put'; task: PutBack }
  | { kind: 'correct'; correction: Correction }
  | { kind: 'drill'; drill: Drill; n: number; of: number; /** Asked once more, because the first pick missed. */ again?: boolean }
  | { kind: 'story' }
  | { kind: 'quranWords' }
  | { kind: 'ayah'; ayah: AyahOf }
  | { kind: 'finish' };

/**
 * Which order a rung's pages are in: 2 for Level 1, which follows the Madinah readers (ADR 0030), 1
 * for every other rung. A place kept under one order means nothing under the other, so it is kept
 * with this number.
 */
export const layoutOf = (waypointId: string): 1 | 2 => (waypointId.startsWith('b1-') ? 2 : 1);

/** The most word cards on one page: what a small phone shows without the pictures shrinking to nothing. */
export const LOOK_MOST = 4;

/** A rung's words over as few pages as hold them, shared out evenly so no page is left with one card. */
export function lookPages(words: readonly ArEn[]): LessonPage[] {
  const of = Math.ceil(words.length / LOOK_MOST);
  return Array.from({ length: of }, (_, n) => ({
    kind: 'look',
    words: words.slice(Math.ceil((n * words.length) / of), Math.ceil(((n + 1) * words.length) / of)),
    n,
    of,
  }));
}

/** The words a picture shows, then the small words, each in the lesson's own order: a rung opens on what can be seen. */
export const picturesFirst = (words: readonly ArEn[]): ArEn[] => {
  const seen = (w: ArEn) => pictureFor(w.ar) !== null;
  return [...words.filter(seen), ...words.filter((w) => !seen(w))];
};

const isGround = (waypointId: string) => waypointId.startsWith('g-');

/** The first example, with the meanings of two others beside its own. Not in the Ground, where examples are letters. */
export function meetingFor(waypointId: string, visit = 0): Meeting | null {
  const examples = chapterFor(waypointId)?.examples ?? [];
  if (isGround(waypointId) || examples.length === 0) return null;
  const [first, ...rest] = examples;
  const others = [...new Set(rest.map((e) => e.en))].filter((en) => en !== first.en).slice(0, 2);
  if (others.length < 2) return null;
  return mixed({ ar: first.ar, options: [first.en, ...others], answer: 0 }, seedOf(`${waypointId}.meet`) + visit);
}

/**
 * The pages of a rung. `visit` changes on every opening: the options change places, and another
 * sentence and word are asked for, so an answer can be known but not remembered by where it sat.
 */
export function lessonPages(waypointId: string, visit = 0): LessonPage[] {
  const chapter = chapterFor(waypointId);
  if (!chapter) return [];
  const place = QUESTION_PLACE[waypointId] ?? [];
  const drills = practiceFor(waypointId).map((d) => (visit === 0 ? d : mixed(d, seedOf(d.id) + visit)));
  const own = drills.filter((d) => d.id.startsWith(`${waypointId}.`));
  const after = (idea: number) => own.filter((_, k) => place[k] === idea);
  const placed = new Set(chapter.teach.flatMap((_, idea) => after(idea)));

  let n = 0;
  const ask = (list: readonly Drill[]) =>
    list.map((drill): LessonPage => ({ kind: 'drill', drill, n: n++, of: drills.length }));
  const one = (tasks: readonly PutBack[]): LessonPage[] =>
    tasks.length > 0 ? [{ kind: 'put', task: tasks[(seedOf(waypointId) + visit) % tasks.length] }] : [];

  const meeting = meetingFor(waypointId, visit);
  const rounds = listenRounds(chapter.words).map((r, i) => mixed(r, seedOf(`${waypointId}.listen.${i}`) + visit));
  const hear = hearRounds(waypointId, visit);
  const family = familyOf(waypointId, visit);
  const words: LessonPage[] = chapter.words.length > 0 ? [{ kind: 'words', words: chapter.words }] : [];
  // A letter means nothing before its first explanation, so in the Ground the tiles follow it.
  const ayah = ayahOf(waypointId);
  const correction = correctionFor(waypointId, visit);
  const wordsAfterFirst = isGround(waypointId) && chapter.teach.length > 0;
  const examples = chapter.examples.map((example, k): LessonPage => ({ kind: 'example', example, n: k }));
  const ending: LessonPage[] = endingFallFor(waypointId) ? [{ kind: 'ending' }] : [];
  const games: LessonPage[] = [
    ...(rounds.length > 0 ? [{ kind: 'listen', rounds } as const] : []),
    ...(hear.length > 0 ? [{ kind: 'hear', rounds: hear } as const] : []),
  ];
  const root: LessonPage[] = family ? [{ kind: 'family', family }] : [];
  const make: LessonPage[] = [
    ...one(buildFrom(waypointId, chapter.examples)),
    ...one(spellFrom(waypointId, chapter.words)),
    ...(correction ? [{ kind: 'correct', correction } as const] : []),
  ];
  const story: LessonPage[] = storyOf(waypointId) ? [{ kind: 'story' }] : [];
  const close: LessonPage[] = [
    ...(quranWordsOf(waypointId).length > 0 ? [{ kind: 'quranWords' } as const] : []),
    ...(ayah ? [{ kind: 'ayah', ayah } as const] : []),
    { kind: 'finish' },
  ];

  if (layoutOf(waypointId) === 2) {
    // The readers' order: see and hear, say, notice, practise, read, and only then the rule and the word list.
    const notice = NOTICE[waypointId];
    return [
      { kind: 'cover' },
      ...lookPages(picturesFirst(chapter.words)),
      ...examples,
      ...(notice ? [{ kind: 'notice', notice } as const] : []),
      ...ask(own),
      ...make,
      ...ask(drills.filter((d) => !own.includes(d))),
      ...story,
      { kind: 'note' },
      ...ending,
      ...words,
      ...games,
      ...root,
      ...close,
    ];
  }

  return [
    { kind: 'cover' },
    ...(wordsAfterFirst ? [] : words),
    ...(meeting ? [{ kind: 'meet', meeting } as const] : []),
    ...chapter.teach.flatMap((text, idea): LessonPage[] => [
      { kind: 'teach', text, n: idea },
      ...(wordsAfterFirst && idea === 0 ? words : []),
      ...ask(after(idea)),
    ]),
    ...ending,
    ...games,
    ...examples,
    ...root,
    ...make,
    ...ask(drills.filter((d) => !placed.has(d))),
    ...story,
    ...close,
  ];
}

/**
 * The book with its missed questions asked once more, options moved, before the story, the note, the Quran
 * pages and the closing page. They come after every question, so the page a question is answered on never shifts.
 */
export function withAgain(pages: readonly LessonPage[], missed: readonly string[], visit = 0): LessonPage[] {
  const drills = missed.flatMap((id) => pages.flatMap((p) => (p.kind === 'drill' && !p.again && p.drill.id === id ? [p.drill] : [])));
  if (drills.length === 0) return [...pages];
  const again = drills.map(
    (d, n): LessonPage => ({ kind: 'drill', drill: mixed(d, seedOf(`${d.id}.again`) + visit), n, of: drills.length, again: true }),
  );
  const close = pages.findIndex((p) => p.kind === 'story' || p.kind === 'note' || p.kind === 'quranWords' || p.kind === 'ayah' || p.kind === 'finish');
  return [...pages.slice(0, close), ...again, ...pages.slice(close)];
}

/** The idea of this rung a question tests, counted from 0; null for a question from another rung or of no one idea. */
export function ideaOf(waypointId: string, drillId: string): number | null {
  const [rung, k] = [drillId.slice(0, drillId.lastIndexOf('.')), Number(drillId.slice(drillId.lastIndexOf('.') + 1)) - 1];
  if (rung !== waypointId) return null;
  const idea = QUESTION_PLACE[waypointId]?.[k] ?? -1;
  return idea < 0 ? null : idea;
}

/** The page of the idea a question tests: where "see the idea again" leads. */
export function ideaPageOf(pages: readonly LessonPage[], waypointId: string, drillId: string): number | null {
  const idea = ideaOf(waypointId, drillId);
  if (idea === null) return null;
  const at = pages.findIndex((p) => p.kind === 'teach' && p.n === idea);
  return at < 0 ? null : at;
}

/** A stable id per page, for keys and test ids. */
export function pageId(p: LessonPage): string {
  switch (p.kind) {
    case 'teach':
      return `teach-${p.n}`;
    case 'look':
      return `look-${p.n}`;
    case 'example':
      return `example-${p.n}`;
    case 'drill':
      return `${p.again ? 'again' : 'drill'}-${p.drill.id}`;
    case 'put':
      return `put-${p.task.id}`;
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

/** Whether a meaning is only how the Arabic sounds, as on the letter steps, where `{ba}` marks a sound. */
export const soundOnly = (en: string) => /\{/.test(en) && en.replace(/\{[^}]*\}/g, '').replace(/[\s.,;:–-]/g, '') === '';

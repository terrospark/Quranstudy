import type { Verse } from '../../api/types';
import { blend, contrast, withAlpha } from '../../theme/contrast';
import { uthmanicHafsText } from '../reader/uthmanicHafsText';
import type { LearnPath } from './learnPath';

/**
 * The first page of the mushaf, lit by what a learner has studied. Pure: no React, no fonts.
 *
 * Every word of Al-Fātiḥah is tied to the lesson that teaches it, by its Quran.com location
 * ("1:2:3" = surah 1, ayah 2, word 3). A word no lesson teaches yet is null, never guessed.
 * Ids that a curriculum does not contain also resolve to "not in a lesson yet".
 */
export const FATIHAH_LESSONS: Readonly<Record<string, string | null>> = {
  // بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
  '1:1:1': 'stage1-lesson-1',
  '1:1:2': 'stage1-lesson-1',
  '1:1:3': 'stage3-lesson-1',
  '1:1:4': 'stage3-lesson-1',
  // ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ
  // Lesson 1 shows ٱلْحَمْدُ in 1:2 but marks it not yet known, so no lesson teaches it yet.
  '1:2:1': null,
  '1:2:2': 'stage1-lesson-1',
  '1:2:3': 'stage1-lesson-1',
  '1:2:4': 'stage1-lesson-1',
  // ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
  '1:3:1': 'stage3-lesson-1',
  '1:3:2': 'stage3-lesson-1',
  // مَٰلِكِ يَوْمِ ٱلدِّينِ
  '1:4:1': 'stage2-lesson-1',
  '1:4:2': 'stage2-lesson-1',
  '1:4:3': 'stage2-lesson-1',
  // إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ
  '1:5:1': 'stage1-lesson-4',
  '1:5:2': 'stage2-lesson-2',
  '1:5:3': 'stage1-lesson-4',
  '1:5:4': 'stage3-lesson-2',
  // ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ
  '1:6:1': 'stage1-lesson-4',
  '1:6:2': 'stage2-lesson-2',
  '1:6:3': 'stage2-lesson-2',
  // صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ
  '1:7:1': 'stage2-lesson-2',
  '1:7:2': 'stage4-lesson-1',
  // ن ع م is only a wrong option in Lesson 9's root quiz, never taught.
  '1:7:3': null,
  '1:7:4': 'stage1-lesson-4',
  '1:7:5': null,
  '1:7:6': null,
  '1:7:7': 'stage1-lesson-4',
  // وَلَا: لَا is taught in Lesson 3 and وَ in Lesson 5, so it is whole once Lesson 5 is done.
  '1:7:8': 'stage1-lesson-5',
  '1:7:9': null,
};

/** known: its lesson is done. next: the very next lesson teaches it. later: further on, or not yet taught. neutral: progress unknown, so the page claims nothing. */
export type LitState = 'known' | 'next' | 'later' | 'neutral';

export interface LitLesson {
  id: string;
  /** 1-based position in the whole course. */
  number: number;
  title: string;
}

export interface LitWord {
  key: string;
  location: string;
  /** QCF V2 page-1 glyph(s); null when the API left it out. */
  glyph: string | null;
  /** The same word for the UthmanicHafs fallback face. */
  text: string;
  /** The word as plain Uthmani text, for screen readers. */
  arabic: string;
  /** The ayah-end medallion: drawn, never pressable, hidden from screen readers. */
  marker: boolean;
  gloss: string | null;
  state: LitState;
  lesson: LitLesson | null;
}

export interface LitLine {
  key: string;
  lineNumber: number;
  words: LitWord[];
}

export interface LitPage {
  lines: LitLine[];
  /** Words (not markers) whose lesson is done. */
  known: number;
  /** Words on the page, markers excluded. */
  total: number;
  /** Every token carries a QCF glyph, so the page font can draw all of it. */
  hasGlyphs: boolean;
}

function lessonIndex(path: LearnPath | null): Map<string, LitLesson & { completed: boolean; isNext: boolean }> {
  const index = new Map<string, LitLesson & { completed: boolean; isNext: boolean }>();
  if (!path) return index;
  let number = 0;
  for (const stage of path.stages) {
    for (const l of stage.lessons) {
      number += 1;
      index.set(l.id, { id: l.id, number, title: l.title, completed: l.completed, isNext: l.isNext });
    }
  }
  return index;
}

/**
 * Lays page 1 out by its printed lines and lights each word. `progressKnown` false (a guest, or
 * progress that failed to load) draws every word the same, so the page never claims a word the
 * learner may not know, nor hides one they do.
 */
export function buildLitPage(verses: readonly Verse[], path: LearnPath | null, progressKnown: boolean): LitPage {
  const lessons = lessonIndex(path);
  const byLine = new Map<number, LitWord[]>();
  let known = 0;
  let total = 0;
  let hasGlyphs = true;

  const ordered = [...verses].sort((a, b) => a.verseNumber - b.verseNumber);
  for (const verse of ordered) {
    const words = [...verse.words].sort((a, b) => a.position - b.position);
    for (const w of words) {
      if (w.pageNumber !== 1) continue;
      const marker = w.charType === 'end';
      const glyph = w.codeV2?.trim() ? w.codeV2.trim() : null;
      if (!glyph) hasGlyphs = false;
      const lessonId = marker ? null : FATIHAH_LESSONS[w.location] ?? null;
      const found = lessonId ? lessons.get(lessonId) ?? null : null;
      const state: LitState = marker || !progressKnown
        ? 'neutral'
        : found?.completed
          ? 'known'
          : found?.isNext
            ? 'next'
            : 'later';
      if (!marker) {
        total += 1;
        if (state === 'known') known += 1;
      }
      const gloss = w.translation?.text?.trim() || null;
      const word: LitWord = {
        key: `${w.location}:${w.charType}`,
        location: w.location,
        glyph,
        text: uthmanicHafsText(w.textUthmani, marker),
        arabic: w.textUthmani,
        marker,
        gloss: marker ? null : gloss,
        state,
        lesson: found ? { id: found.id, number: found.number, title: found.title } : null,
      };
      const line = byLine.get(w.lineNumber) ?? [];
      line.push(word);
      byLine.set(w.lineNumber, line);
    }
  }

  const lines = [...byLine.entries()]
    .sort(([a], [b]) => a - b)
    .map(([lineNumber, words]) => ({ key: `p1-l${lineNumber}`, lineNumber, words }));
  return { lines, known, total, hasGlyphs: hasGlyphs && lines.length > 0 };
}

/**
 * The faintest alpha of `ink` over `surface` that still reads at 3:1 (WCAG non-text contrast),
 * so an unlearned word recedes without ever disappearing. `surface` is the card as drawn: a
 * translucent card is first laid over `ground`. Rounded up to the next 0.05.
 */
export function faintAlpha(ink: string, surface: string, ground = '#FFFFFF'): number {
  const under = blend(surface, blend(ground, '#FFFFFF'));
  for (let step = 4; step <= 20; step += 1) {
    const alpha = step / 20;
    if (contrast(withAlpha(ink, alpha), under) >= 3) return alpha;
  }
  return 1;
}

export interface BarSegment {
  id: string;
  number: number;
  title: string;
  /** Width as a share of 100: how much of the Quran's words this lesson adds. */
  share: number;
  completed: boolean;
  isNext: boolean;
}

export interface LessonBar {
  segments: BarSegment[];
  /** What the course leaves for later reading, as a share of 100. */
  rest: number;
  /** % of the Quran's words a learner has met (the furthest done lesson's coverage); null if unknown. */
  familiar: number | null;
  done: number;
}

/**
 * One segment per lesson, as wide as the coverage it adds. Null when any lesson lacks a coverage
 * figure or the figures do not rise, so the bar is never drawn from made-up numbers.
 */
export function lessonBar(path: LearnPath | null, progressKnown: boolean): LessonBar | null {
  if (!path) return null;
  const lessons = path.stages.flatMap((s) => s.lessons);
  if (lessons.length === 0) return null;
  const segments: BarSegment[] = [];
  let previous = 0;
  let number = 0;
  for (const l of lessons) {
    number += 1;
    if (l.coverage === null || l.coverage <= previous) return null;
    segments.push({
      id: l.id,
      number,
      title: l.title,
      share: l.coverage - previous,
      completed: progressKnown && l.completed,
      isNext: progressKnown && l.isNext,
    });
    previous = l.coverage;
  }
  const done = segments.filter((s) => s.completed).length;
  const reached = lessons.filter((l) => progressKnown && l.completed).map((l) => l.coverage ?? 0);
  return {
    segments,
    rest: Math.max(0, 100 - previous),
    familiar: progressKnown ? (reached.length ? Math.max(...reached) : 0) : null,
    done,
  };
}

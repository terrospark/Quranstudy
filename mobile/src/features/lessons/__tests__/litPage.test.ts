import { readFileSync } from 'fs';
import { join } from 'path';
import type { QuranLesson, QuranLessonCurriculum } from '../../../api/quranLessons';
import { page1Verses } from '../../../test-utils/page1';
import { blend, contrast, withAlpha } from '../../../theme/contrast';
import { palette, type Family } from '../../../theme/palettes';
import { mushafWidth } from '../../reader/mushafWidths';
import { MUSHAF_MEASURE_SIZE, MUSHAF_WORD_GAP_RATIO } from '../../reader/mushafLayout';
import { FALLBACK_SCALE } from '../LitMushafPage';
import { learnPath, withoutNext } from '../learnPath';
import { buildLitPage, FATIHAH_LESSONS, faintAlpha, lessonBar } from '../litPage';

jest.mock('../../../api/queries', () => ({ useVersesByPage: jest.fn() }));
jest.mock('../../reader/qcfFont', () => ({ useQcfPageFont: () => null, useHoldForQcfFont: () => false }));

/** The real course: ids, order and coverage as the server ships them. */
const COURSE: [string, number, number, number][] = [
  ['stage1-lesson-1', 1, 1, 12],
  ['stage1-lesson-2', 1, 2, 22],
  ['stage1-lesson-3', 1, 3, 32],
  ['stage1-lesson-4', 1, 4, 41],
  ['stage1-lesson-5', 1, 5, 50],
  ['stage2-lesson-1', 2, 1, 58],
  ['stage2-lesson-2', 2, 2, 65],
  ['stage3-lesson-1', 3, 1, 72],
  ['stage3-lesson-2', 3, 2, 76],
  ['stage4-lesson-1', 4, 1, 82],
  ['stage4-lesson-2', 4, 2, 85],
];

const curriculum = (coverage = true): QuranLessonCurriculum => ({
  version: 1,
  stages: [1, 2, 3, 4].map((stage) => ({ stage, title: `Stage ${stage}` })) as never,
  lessons: COURSE.map(
    ([id, stage, order, pct]) =>
      ({
        id,
        stage,
        order,
        title: `Lesson ${id}`,
        arabicTitle: '',
        subtitle: '',
        estimatedMinutes: 4,
        ...(coverage ? { coveragePercent: pct } : {}),
        teach: [],
        practice: [],
        apply: {} as never,
      }) as QuranLesson,
  ),
});

const pathAfter = (...done: string[]) => learnPath(curriculum(), new Set(done));
const word = (page: ReturnType<typeof buildLitPage>, location: string) =>
  page.lines.flatMap((l) => l.words).find((w) => w.location === location && !w.marker)!;

describe('the word map', () => {
  it('ties all 29 words of Al-Fātiḥah, and nothing else, to a place in the course', () => {
    const words = page1Verses.flatMap((v) => v.words.filter((w) => w.charType === 'word').map((w) => w.location));
    expect(words).toHaveLength(29);
    expect(Object.keys(FATIHAH_LESSONS).sort()).toEqual([...words].sort());
  });

  it('names only lessons the server really ships', () => {
    const root = join(__dirname, '../../../../../server/src/quranLessons');
    const server = readFileSync(join(root, 'curriculum.ts'), 'utf8') + readFileSync(join(root, 'stages2to4.ts'), 'utf8');
    for (const id of new Set(Object.values(FATIHAH_LESSONS).filter(Boolean))) {
      expect(server).toContain(`id: '${id}'`);
    }
  });
});

describe('buildLitPage', () => {
  it('sets page 1 on its printed lines 2 to 8, ayah markers included', () => {
    const page = buildLitPage(page1Verses, pathAfter(), true);
    expect(page.lines.map((l) => l.lineNumber)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(page.lines.map((l) => l.words.length)).toEqual([5, 5, 7, 6, 6, 4, 3]);
    expect(page.lines[0]!.words.map((w) => w.glyph).join('')).toBe('ﱁﱂﱃﱄﱅ');
    expect(page.lines[6]!.words.map((w) => w.glyph).join('')).toBe('ﱢﱣﱤ');
    expect(page.total).toBe(29);
    expect(page.hasGlyphs).toBe(true);
  });

  it('lights the words of finished lessons and golds the next lesson', () => {
    const page = buildLitPage(page1Verses, pathAfter('stage1-lesson-1', 'stage1-lesson-2', 'stage1-lesson-3'), true);
    expect(page.known).toBe(5);
    expect(['1:1:1', '1:1:2', '1:2:2', '1:2:3', '1:2:4'].map((l) => word(page, l).state)).toEqual(
      Array(5).fill('known'),
    );
    // Lesson 1 shows ٱلْحَمْدُ but marks it not yet known; ن ع م is never taught.
    expect(word(page, '1:2:1')).toMatchObject({ state: 'later', lesson: null });
    expect(word(page, '1:7:3')).toMatchObject({ state: 'later', lesson: null });
    expect(['1:5:1', '1:5:3', '1:6:1', '1:7:4', '1:7:7'].map((l) => word(page, l).state)).toEqual(Array(5).fill('next'));
    expect(word(page, '1:4:1')).toMatchObject({ state: 'later', lesson: { id: 'stage2-lesson-1', number: 6 } });
    expect(word(page, '1:7:5')).toMatchObject({ state: 'later', lesson: null });
    expect(word(page, '1:2:3').gloss).toBe('the Lord');
  });

  it('claims nothing when progress is unknown', () => {
    const page = buildLitPage(page1Verses, withoutNext(pathAfter('stage1-lesson-1')), false);
    expect(page.known).toBe(0);
    expect(new Set(page.lines.flatMap((l) => l.words.map((w) => w.state)))).toEqual(new Set(['neutral']));
  });

  it('keeps ayah markers out of the count and never makes them words', () => {
    const page = buildLitPage(page1Verses, pathAfter(), true);
    const markers = page.lines.flatMap((l) => l.words).filter((w) => w.marker);
    expect(markers).toHaveLength(7);
    expect(markers.every((m) => m.state === 'neutral' && m.gloss === null && m.lesson === null)).toBe(true);
  });

  it('turns lesson ids the course lacks into "not in a lesson yet"', () => {
    const short = learnPath({ ...curriculum(), lessons: curriculum().lessons.slice(0, 5) }, new Set());
    const page = buildLitPage(page1Verses, short, true);
    expect(word(page, '1:4:1')).toMatchObject({ state: 'later', lesson: null });
  });

  it('notices a missing glyph so the page falls back as a whole', () => {
    const broken = page1Verses.map((v, i) =>
      i === 3 ? { ...v, words: v.words.map((w, k) => (k === 0 ? { ...w, codeV2: '' } : w)) } : v,
    );
    expect(buildLitPage(broken, pathAfter(), true).hasGlyphs).toBe(false);
  });
});

describe('lessonBar', () => {
  it('sizes each lesson by what it adds and leaves the rest of the Quran visible', () => {
    const bar = lessonBar(pathAfter('stage1-lesson-1', 'stage1-lesson-2'), true)!;
    expect(bar.segments.map((s) => s.share)).toEqual([12, 10, 10, 9, 9, 8, 7, 7, 4, 6, 3]);
    expect(bar.rest).toBe(15);
    expect(bar.familiar).toBe(22);
    expect(bar.done).toBe(2);
    expect(bar.segments[2]!.isNext).toBe(true);
  });

  it('reports 0% before the first lesson, and no figure when progress is unknown', () => {
    expect(lessonBar(pathAfter(), true)!.familiar).toBe(0);
    const unknown = lessonBar(withoutNext(pathAfter('stage1-lesson-1')), false)!;
    expect(unknown.familiar).toBeNull();
    expect(unknown.segments.some((s) => s.completed || s.isNext)).toBe(false);
  });

  it('draws nothing rather than invent widths when coverage is missing', () => {
    expect(lessonBar(learnPath(curriculum(false), new Set()), true)).toBeNull();
    expect(lessonBar(null, true)).toBeNull();
  });
});

describe('faintAlpha', () => {
  const families: Family[] = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'];
  it.each(families.flatMap((f) => [[f, false], [f, true]] as [Family, boolean][]))(
    'keeps unlearned words at 3:1 or better on %s (dark %s)',
    (family, dark) => {
      const j = palette(family, dark);
      const surface = blend(j.card, j.bg);
      const alpha = faintAlpha(j.ink, surface);
      expect(contrast(withAlpha(j.ink, alpha), surface)).toBeGreaterThanOrEqual(3);
      expect(alpha).toBeLessThan(1);
    },
  );
});

describe('the UthmanicHafs fallback', () => {
  it('fits every page-1 line inside the width the page font is fitted to', () => {
    const page = buildLitPage(page1Verses, pathAfter(), true);
    const widest = Math.max(
      ...page.lines.map((line) => {
        const ink = line.words.reduce((sum, w) => sum + mushafWidth('UthmanicHafs', w.text), 0);
        return ink / MUSHAF_MEASURE_SIZE + (line.words.length - 1) * MUSHAF_WORD_GAP_RATIO;
      }),
    );
    expect(widest).toBeGreaterThan(10);
    expect(widest * FALLBACK_SCALE).toBeLessThanOrEqual(12.4);
  });
});

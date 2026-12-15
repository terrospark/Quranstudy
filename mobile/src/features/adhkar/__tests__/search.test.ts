import { HISN } from '../hisn.generated';
import { chapterById, chapterTitleEn } from '../logic';
import { searchChapters } from '../search';
import type { HisnChapter } from '../types';

const ids = (chs: HisnChapter[]) => chs.map((c) => c.id);

it('an empty query gives all 132 chapters in book order', () => {
  expect(ids(searchChapters(HISN, ''))).toEqual(ids([...HISN]));
  expect(searchChapters(HISN, '   ')).toHaveLength(132);
});

it('"sleep" finds the adhkar before sleeping (chapter 28)', () => {
  expect(ids(searchChapters(HISN, 'sleep'))).toContain(28);
});

it('English matching ignores case and extra spaces', () => {
  expect(ids(searchChapters(HISN, '  BEFORE   Sleeping '))).toEqual([28]);
});

it('an Arabic title typed without harakat finds its chapter', () => {
  const ch = chapterById(2)!; // دعاء ُلبْس الثوب, written with harakat in the book
  expect(ch.titleAr).toMatch(/[ً-ْ]/);
  const bare = ch.titleAr.replace(/[ً-ْ]/g, '');
  expect(ids(searchChapters(HISN, bare))).toContain(2);
});

it('Arabic matching ignores spacing and hamza forms', () => {
  // أذكار النوم, typed without the hamza and the space
  expect(ids(searchChapters(HISN, 'اذكارالنوم'))).toContain(28);
});

it('keeps book order and does not touch its input', () => {
  const input = [...HISN].reverse();
  const before = ids(input);
  const found = searchChapters(input, 'clothes');
  expect(ids(input)).toEqual(before);
  expect(found.length).toBeGreaterThan(1);
  // The order it was given, not resorted.
  expect(ids(found)).toEqual(before.filter((id) => ids(found).includes(id)));
  // An empty query hands back a copy, never the array itself.
  expect(searchChapters(input, '')).not.toBe(input);
});

it('a query that matches nothing gives nothing', () => {
  expect(searchChapters(HISN, 'zzqx')).toEqual([]);
  expect(searchChapters(HISN, 'ظظظظ')).toEqual([]);
});

it('a query of harakat alone matches nothing rather than everything', () => {
  expect(searchChapters(HISN, 'َ')).toEqual([]);
});

it('English titles start with a capital, as the book sets them', () => {
  expect(chapterTitleEn(chapterById(1)!)).toBe('Supplications for when you wake up');
  expect(chapterTitleEn(chapterById(28)!)).toBe('What to say before sleeping');
});

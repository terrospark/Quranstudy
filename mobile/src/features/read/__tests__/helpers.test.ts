import type { Chapter, Juz } from '../../../api/types';
import { juzRows, juzStart, surahsByStartingJuz, surahDescriptor } from '../readLayout';
import { relativeDay } from '../relativeDay';
import { surahSubtitle } from '../surahSubtitle';
import { weekDays } from '../weekDays';

const fatihah: Chapter = { id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'الفاتحة', translatedName: 'The Opener', versesCount: 7, revelationPlace: 'makkah', firstPage: 1, bismillahPre: false };
const madani: Chapter = { ...fatihah, id: 2, nameSimple: 'Al-Baqarah', versesCount: 286, revelationPlace: 'madinah' };
const aliImran: Chapter = { ...fatihah, id: 3, nameSimple: 'Ali-Imran', versesCount: 200, firstPage: 50 };
const nisa: Chapter = { ...fatihah, id: 4, nameSimple: 'An-Nisa', versesCount: 176, firstPage: 77 };

describe('Read layout', () => {
  const juzs: Juz[] = [
    { number: 1, verseMapping: { 1: '1-7', 2: '1-141' } },
    { number: 2, verseMapping: { 2: '142-252' } },
    { number: 3, verseMapping: { 2: '253-286', 3: '1-92' } },
    { number: 4, verseMapping: { 3: '93-200', 4: '1-23' } },
  ];

  it('groups surahs by the juz containing their first verse and omits empty juz groups', () => {
    expect(surahsByStartingJuz([fatihah, madani, aliImran, nisa], juzs)).toEqual([
      { juz: 1, chapters: [fatihah, madani] },
      { juz: 3, chapters: [aliImran] },
      { juz: 4, chapters: [nisa] },
    ]);
  });

  it('keeps a row for a juz in which no surah starts, naming the surah it lies within', () => {
    expect(juzRows([fatihah, madani, aliImran, nisa], juzs)).toEqual([
      { juz: 1, chapters: [fatihah, madani] },
      { juz: 2, chapters: [], within: madani },
      { juz: 3, chapters: [aliImran] },
      { juz: 4, chapters: [nisa] },
    ]);
    expect(juzRows([], juzs)).toEqual([]);
  });

  it('finds each juz start and formats the requested surah subtitle', () => {
    expect(juzStart(juzs[2]!)).toEqual({ chapter: 2, verse: 253 });
    expect(surahDescriptor(fatihah)).toBe('The Opener · 7 ayat · Makkah');
    expect(surahDescriptor(madani)).toBe('The Opener · 286 ayat · Madinah');
  });

  it('returns no groups when no surah starts in the supplied juz data', () => {
    expect(surahsByStartingJuz([fatihah], [{ number: 2, verseMapping: { 1: '2-7' } }])).toEqual([]);
    expect(juzStart({ number: 1, verseMapping: {} })).toBeNull();
  });
});

describe('weekDays', () => {
  it('maps a 7-day history to statuses and weekday letters, today last', () => {
    const history = ['done', 'done', 'grace', 'missed', 'done', 'done', 'missed'].map((status, i) => ({
      date: `2026-11-0${i + 3}`,
      status: status as 'done' | 'grace' | 'missed',
    }));
    const days = weekDays(history, '2026-11-09');
    expect(days.map((d) => d.status)).toEqual(['done', 'done', 'rest', 'missed', 'done', 'done', 'today']);
    expect(days.map((d) => d.letter)).toEqual(['T', 'W', 'T', 'F', 'S', 'S', 'M']);
    expect(days[6]!.name).toBe('Monday');
  });
  it('is seven missed days ending today without history', () => {
    const days = weekDays(undefined, '2026-11-09');
    expect(days).toHaveLength(7);
    expect(days[6]).toMatchObject({ date: '2026-11-09', status: 'today' });
    expect(days[0]).toMatchObject({ date: '2026-11-03', status: 'missed' });
  });
});

describe('surahSubtitle', () => {
  it('unread: verses and place; partial: continue from the next verse; completed', () => {
    expect(surahSubtitle(fatihah, undefined)).toEqual({ text: '7 ayat · Makkah', verse: null, fraction: 0 });
    expect(surahSubtitle(madani, { chapter: 2, read: 0, lastVerse: 0, lastDate: '' })).toEqual({ text: '286 ayat · Madinah', verse: null, fraction: 0 });
    expect(surahSubtitle(madani, { chapter: 2, read: 2, lastVerse: 2, lastDate: '2026-11-09' })).toEqual({ text: 'Continue from ayah 3', verse: 3, fraction: 2 / 286 });
    expect(surahSubtitle(fatihah, { chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-09' })).toEqual({ text: 'Completed · 7 ayat', verse: null, fraction: 1 });
    // The next verse never passes the surah's length.
    expect(surahSubtitle(fatihah, { chapter: 1, read: 3, lastVerse: 7, lastDate: '2026-11-09' }).verse).toBe(7);
  });
});

describe('relativeDay', () => {
  it('says Today, Yesterday, else the short date', () => {
    expect(relativeDay('2026-11-09', '2026-11-09')).toBe('Today');
    expect(relativeDay('2026-11-08', '2026-11-09')).toBe('Yesterday');
    expect(relativeDay('2026-11-03', '2026-11-09')).toBe('3 Nov');
  });
});

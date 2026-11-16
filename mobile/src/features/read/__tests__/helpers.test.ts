import type { Chapter } from '../../../api/types';
import { relativeDay } from '../relativeDay';
import { surahProgress } from '../surahProgress';
import { weekDays } from '../weekDays';

const fatihah: Chapter = { id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'الفاتحة', translatedName: 'The Opener', versesCount: 7, revelationPlace: 'makkah', firstPage: 1, bismillahPre: false };
const madani: Chapter = { ...fatihah, id: 2, nameSimple: 'Al-Baqarah', versesCount: 286, revelationPlace: 'madinah' };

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

describe('surahProgress', () => {
  it('returns the start, next unread verse and partial progress without legacy row labels', () => {
    expect(surahProgress(fatihah, undefined)).toEqual({ verse: null, fraction: 0 });
    expect(surahProgress(madani, { chapter: 2, read: 0, lastVerse: 0, lastDate: '' })).toEqual({ verse: null, fraction: 0 });
    expect(surahProgress(madani, { chapter: 2, read: 2, lastVerse: 2, lastDate: '2026-11-09' })).toEqual({ verse: 3, fraction: 2 / 286 });
    expect(surahProgress(fatihah, { chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-09' })).toEqual({ verse: null, fraction: 1 });
    // The next verse never passes the surah's length.
    expect(surahProgress(fatihah, { chapter: 1, read: 3, lastVerse: 7, lastDate: '2026-11-09' }).verse).toBe(7);
  });
});

describe('relativeDay', () => {
  it('says Today, Yesterday, else the short date', () => {
    expect(relativeDay('2026-11-09', '2026-11-09')).toBe('Today');
    expect(relativeDay('2026-11-08', '2026-11-09')).toBe('Yesterday');
    expect(relativeDay('2026-11-03', '2026-11-09')).toBe('3 Nov');
  });
});

import type { Chapter, DailyPortionSlice, DailyPortionState } from '../../../api/types';
import { waysDone } from '../doneModel';

const slice = (keys: string[], done: string[] = []): DailyPortionSlice => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});
const chapters = [{ id: 67, nameSimple: 'Al-Mulk' }] as Chapter[];
const read = ['67:1', '67:2', '67:3', '67:4'];
const mem = ['67:5', '67:6', '67:7'];
const state = (over: Partial<DailyPortionState> = {}, ways: 'read' | 'memorize' | 'either' = 'either'): DailyPortionState => ({
  settings: { unit: 'ayahs', amount: 4, ways, memorizeUnit: 'ayahs', memorizeAmount: 3, memorizeStartPosition: null, reminderTime: null, timezone: 'UTC', includeAdhkar: false },
  today: { date: 'd', amountDone: 0, completed: true, completedBy: 'memorize', memorizeDone: 3, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 1, longest: 1, graceAvailable: false } as DailyPortionState['streak'],
  portion: slice(read),
  memorize: slice(mem, mem),
  portionError: null,
  ...over,
});

it('says the day was done by memorizing, with the memorized range and an extra read', () => {
  expect(waysDone(state(), chapters)).toEqual({
    way: 'memorize',
    headline: '3 ayat memorized today',
    range: 'Al-Mulk, ayat 5 to 7',
    marks: [5, 6, 7],
    by: 'Done by memorizing',
    extra: { way: 'read', label: 'Read more, as an extra' },
  });
});

it('says the day was done by reading, and offers memorizing as the extra', () => {
  const s = state({ today: { date: 'd', amountDone: 4, completed: true, completedBy: 'read', memorizeDone: 0, adhkarMorning: false, adhkarEvening: false }, portion: slice(read, read), memorize: slice(mem) });
  expect(waysDone(s, chapters)).toMatchObject({
    way: 'read',
    headline: '4 ayat read today',
    range: 'Al-Mulk, ayat 1 to 4',
    by: 'Done by reading',
    extra: { way: 'memorize', label: 'Memorize more, as an extra' },
  });
});

it('offers no extra when only one way is enabled', () => {
  const s = state({ portion: null }, 'memorize');
  expect(waysDone(s, chapters)?.extra).toBeNull();
});

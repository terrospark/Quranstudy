import type { DailyPortionSlice, DailyPortionState } from '../../../api/types';
import {
  MEMORIZE_MAX,
  MEMORIZE_START,
  READ_MAX,
  READ_START,
  applyTicks,
  enabledWays,
  memorizeCreditKeys,
  nearerWay,
  nextKeys,
  pace,
  pageTickKeys,
  sliceFor,
  summaryParts,
  wayProgress,
} from '../ways';

const slice = (keys: string[], done: string[] = []): DailyPortionSlice => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});

const state = (over: Partial<DailyPortionState> = {}): DailyPortionState => ({
  settings: {
    unit: 'ayahs',
    amount: 4,
    ways: 'either',
    memorizeUnit: 'ayahs',
    memorizeAmount: 3,
    memorizeStartPosition: null,
    reminderTime: null,
    timezone: 'UTC', includeAdhkar: false,
  },
  today: { date: '2026-12-20', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 0, longest: 0, graceAvailable: false } as DailyPortionState['streak'],
  portion: slice(['2:1', '2:2', '2:3', '2:4']),
  memorize: slice(['3:1', '3:2', '3:3']),
  portionError: null,
  ...over,
});

describe('constants', () => {
  it('match the server limits', () => {
    expect(READ_MAX).toEqual({ ayahs: 300, pages: 40, juz: 30, minutes: 120 });
    expect(MEMORIZE_MAX).toEqual({ ayahs: 30, pages: 5 });
    expect(READ_START).toEqual({ ayahs: 5, pages: 1, juz: 1, minutes: 10 });
    expect(MEMORIZE_START).toEqual({ ayahs: 3, pages: 1 });
  });
});

describe('enabledWays / sliceFor', () => {
  it('lists the ways', () => {
    expect(enabledWays('read')).toEqual(['read']);
    expect(enabledWays('memorize')).toEqual(['memorize']);
    expect(enabledWays('either')).toEqual(['read', 'memorize']);
  });
  it('picks the slice of a way', () => {
    const s = state();
    expect(sliceFor(s, 'read')).toBe(s.portion);
    expect(sliceFor(s, 'memorize')).toBe(s.memorize);
    expect(sliceFor(state({ memorize: null }), 'memorize')).toBeNull();
  });
});

describe('wayProgress', () => {
  it('is empty without a slice', () => {
    expect(wayProgress(null)).toEqual({ done: 0, total: 0, fraction: 0, finished: false });
  });
  it('counts done over total', () => {
    expect(wayProgress(slice(['1:1', '1:2', '1:3', '1:4'], ['1:1']))).toEqual({ done: 1, total: 4, fraction: 0.25, finished: false });
    expect(wayProgress(slice(['1:1'], ['1:1'])).finished).toBe(true);
  });
});

describe('nearerWay', () => {
  it('is the only way when one is on', () => {
    expect(nearerWay(state({ settings: { ...state().settings!, ways: 'memorize' } }))).toBe('memorize');
    expect(nearerWay(state({ settings: { ...state().settings!, ways: 'read' } }))).toBe('read');
  });
  it('is the way further along, read on a tie', () => {
    expect(nearerWay(state())).toBe('read');
    expect(nearerWay(state({ memorize: slice(['3:1', '3:2'], ['3:1']) }))).toBe('memorize');
  });
  it('is null without settings', () => {
    expect(nearerWay(state({ settings: null }))).toBeNull();
  });
});

describe('nextKeys', () => {
  it('takes the first unticked keys of the first surah, up to max', () => {
    const s = slice(['2:1', '2:2', '2:3', '2:4'], ['2:2']);
    expect(nextKeys(s, 2)).toEqual(['2:1', '2:3']);
  });
  it('stops at the surah boundary', () => {
    expect(nextKeys(slice(['2:285', '2:286', '3:1', '3:2']), 10)).toEqual(['2:285', '2:286']);
  });
  it('is empty without a slice or when all done', () => {
    expect(nextKeys(null, 3)).toEqual([]);
    expect(nextKeys(slice(['1:1'], ['1:1']), 3)).toEqual([]);
  });
});

describe('pace', () => {
  it('reads in days under 60 days', () => {
    expect(pace('juz', 1)).toEqual({ value: 30, period: 'days' });
    expect(pace('pages', 12)).toEqual({ value: 51, period: 'days' });
    expect(pace('pages', 10)).toEqual({ value: 2, period: 'months' }); // 61 days
  });
  it('reads in months under two years', () => {
    expect(pace('pages', 5)).toEqual({ value: 4, period: 'months' }); // 121 days
    expect(pace('ayahs', 10)).toEqual({ value: 21, period: 'months' }); // 624 days
  });
  it('reads in years from two years', () => {
    expect(pace('ayahs', 5)).toEqual({ value: 3.4, period: 'years' }); // 1248 days
    expect(pace('ayahs', 1)).toEqual({ value: 17.1, period: 'years' });
  });
});

describe('summaryParts', () => {
  it('shows the ways that are on', () => {
    const s = state().settings!;
    expect(summaryParts(s)).toEqual({ read: { unit: 'ayahs', amount: 4 }, memorize: { unit: 'ayahs', amount: 3 } });
    expect(summaryParts({ ...s, ways: 'read' })).toEqual({ read: { unit: 'ayahs', amount: 4 }, memorize: null });
    expect(summaryParts({ ...s, ways: 'memorize' })).toEqual({ read: null, memorize: { unit: 'ayahs', amount: 3 } });
  });
  it('shows no memorize part without a memorize plan', () => {
    expect(summaryParts({ ...state().settings!, memorizeUnit: null, memorizeAmount: null }).memorize).toBeNull();
  });
});

describe('pageTickKeys', () => {
  it('keeps unticked slice keys that are on the page', () => {
    const s = slice(['2:1', '2:2', '2:3'], ['2:2']);
    expect(pageTickKeys(s, ['2:2', '2:3', '2:9', '3:1'])).toEqual(['2:3']);
    expect(pageTickKeys(null, ['2:3'])).toEqual([]);
  });
});

describe('memorizeCreditKeys', () => {
  const s = slice(['3:1', '3:2', '3:3', '3:4'], ['3:2']);
  it('returns every key of a run fully inside the slice that is not ticked', () => {
    expect(memorizeCreditKeys(slice(['3:1', '3:2', '3:3']), ['3:1', '3:2'])).toEqual(['3:1', '3:2']);
  });
  it('returns only the inside, unticked keys of a run that is partly inside', () => {
    expect(memorizeCreditKeys(s, ['3:2', '3:3', '3:9'])).toEqual(['3:3']);
  });
  it('returns nothing for a run fully outside the slice', () => {
    expect(memorizeCreditKeys(s, ['5:1', '5:2'])).toEqual([]);
  });
  it('returns nothing when there is no slice', () => {
    expect(memorizeCreditKeys(null, ['3:1'])).toEqual([]);
  });
});

describe('applyTicks', () => {
  it('ticks read keys and lowers remaining', () => {
    const r = applyTicks(state(), ['2:1', '2:2'], 'read');
    expect(r.state.portion).toMatchObject({ done: ['2:1', '2:2'], remaining: 2 });
    expect(r.state.today.completed).toBe(false);
    expect(r.completedNow).toBe(false);
  });
  it('ignores keys already done or outside the slice', () => {
    const s = state({ portion: slice(['2:1', '2:2'], ['2:1']) });
    const r = applyTicks(s, ['2:1', '9:9'], 'read');
    expect(r.state).toBe(s);
  });
  it('ticks the memorize slice and counts memorizeDone', () => {
    const r = applyTicks(state(), ['3:1'], 'memorize');
    expect(r.state.memorize).toMatchObject({ done: ['3:1'], remaining: 2 });
    expect(r.state.today.memorizeDone).toBe(1);
    expect(r.state.portion).toEqual(state().portion);
  });
  it('counts ayat read today as they are ticked', () => {
    const r = applyTicks(state(), ['2:1', '2:2'], 'read');
    expect(r.state.today.amountDone).toBe(2);
  });
  it('a pages goal counts as read in full once its slice is finished, and not before', () => {
    const pages = state({ settings: { ...state().settings!, unit: 'pages', amount: 2 } });
    expect(applyTicks(pages, ['2:1'], 'read').state.today.amountDone).toBe(0);
    expect(applyTicks(pages, ['2:1', '2:2', '2:3', '2:4'], 'read').state.today.amountDone).toBe(2);
  });
  it('memorize ticks leave the reading count alone', () => {
    expect(applyTicks(state(), ['3:1'], 'memorize').state.today.amountDone).toBe(0);
  });
  it('completes the day by the way that finished', () => {
    const r = applyTicks(state(), ['3:1', '3:2', '3:3'], 'memorize');
    expect(r.state.today).toMatchObject({ completed: true, completedBy: 'memorize' });
    expect(r.completedNow).toBe(true);
    const again = applyTicks(r.state, ['2:1'], 'read');
    expect(again.completedNow).toBe(false);
    expect(again.state.today.completedBy).toBe('memorize');
  });
});

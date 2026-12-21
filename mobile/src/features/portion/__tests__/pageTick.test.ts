import type { DailyPortionSlice, DailyPortionState } from '../../../api/types';
import { pageTickView, wantsPageTick } from '../pageTick';

const slice = (keys: string[], done: string[] = []): DailyPortionSlice => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});

const state = (over: Partial<DailyPortionState> = {}, unit: 'ayahs' | 'pages' | 'juz' | 'minutes' = 'pages', ways: 'read' | 'memorize' | 'either' = 'read'): DailyPortionState => ({
  settings: { unit, amount: 1, ways, memorizeUnit: 'ayahs', memorizeAmount: 3, memorizeStartPosition: null, reminderTime: null, timezone: 'UTC', includeAdhkar: false },
  today: { date: '2026-12-20', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 0, longest: 0, graceAvailable: false } as DailyPortionState['streak'],
  portion: slice(['2:1', '2:2', '2:3', '2:4']),
  memorize: null,
  portionError: null,
  ...over,
});

describe('wantsPageTick', () => {
  it('is on for pages and juz when reading is one of the ways', () => {
    expect(wantsPageTick(state())).toBe(true);
    expect(wantsPageTick(state({}, 'juz'))).toBe(true);
    expect(wantsPageTick(state({}, 'pages', 'either'))).toBe(true);
  });
  it('is off for ayahs, minutes, memorize only, no portion and no state', () => {
    expect(wantsPageTick(state({}, 'ayahs'))).toBe(false);
    expect(wantsPageTick(state({}, 'minutes'))).toBe(false);
    expect(wantsPageTick(state({ portion: null }))).toBe(false);
    expect(wantsPageTick(state({}, 'pages', 'memorize'))).toBe(false);
    expect(wantsPageTick(state({ settings: null }))).toBe(false);
    expect(wantsPageTick(undefined)).toBe(false);
  });
});

describe('pageTickView', () => {
  it('offers the unticked keys of the page that are in the slice', () => {
    expect(pageTickView(state(), ['1:7', '2:1', '2:2'])).toEqual({ kind: 'mark', keys: ['2:1', '2:2'] });
  });
  it('skips keys already ticked', () => {
    const s = state({ portion: slice(['2:1', '2:2', '2:3'], ['2:1']) });
    expect(pageTickView(s, ['2:1', '2:2'])).toEqual({ kind: 'mark', keys: ['2:2'] });
  });
  it('shows the quiet done state when every slice ayah of the page is ticked', () => {
    const s = state({ portion: slice(['2:1', '2:2'], ['2:1', '2:2']) });
    expect(pageTickView(s, ['2:1', '2:2', '2:3'])).toEqual({ kind: 'done' });
  });
  it('shows nothing for a page outside the slice', () => {
    expect(pageTickView(state(), ['5:1', '5:2'])).toBeNull();
    expect(pageTickView(state(), [])).toBeNull();
  });
  it('shows nothing when the unit is ayahs or minutes, or there is no portion', () => {
    expect(pageTickView(state({}, 'ayahs'), ['2:1'])).toBeNull();
    expect(pageTickView(state({}, 'minutes'), ['2:1'])).toBeNull();
    expect(pageTickView(state({ portion: null }), ['2:1'])).toBeNull();
    expect(pageTickView(undefined, ['2:1'])).toBeNull();
  });
});

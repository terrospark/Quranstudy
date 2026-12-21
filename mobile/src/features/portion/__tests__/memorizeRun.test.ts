import type { DailyPortionSlice, DailyPortionState } from '../../../api/types';
import { memorizeRun, memorizeRunPath } from '../memorizeRun';

const slice = (keys: string[], done: string[] = []): DailyPortionSlice => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});
const state = (memorize: DailyPortionSlice | null): DailyPortionState => ({
  settings: null,
  today: { date: '2026-12-20', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 0, longest: 0, graceAvailable: false } as DailyPortionState['streak'],
  portion: null,
  memorize,
  portionError: null,
});

describe('memorizeRun', () => {
  const keys = ['2:5', '2:6', '2:7', '2:8', '2:9', '2:10'];
  it('takes the first unticked ayat, as many as the method runs', () => {
    expect(memorizeRun(state(slice(keys)), 'threeByThree')).toEqual({ chapter: 2, from: 5, to: 7, keys: ['2:5', '2:6', '2:7'] });
    expect(memorizeRun(state(slice(keys)), 'kuttab')?.keys).toEqual(['2:5', '2:6', '2:7', '2:8', '2:9']);
    expect(memorizeRun(state(slice(keys)), 'counter')).toEqual({ chapter: 2, from: 5, to: 5, keys: ['2:5'] });
  });
  it('skips ticked ayat and continues where the Learner stopped', () => {
    expect(memorizeRun(state(slice(keys, ['2:5', '2:6'])), 'threeByThree')).toMatchObject({ from: 7, to: 9 });
  });
  it('stops at a surah boundary', () => {
    const s = state(slice(['112:3', '112:4', '113:1', '113:2']));
    expect(memorizeRun(s, 'threeByThree')).toMatchObject({ chapter: 112, from: 3, to: 4, keys: ['112:3', '112:4'] });
  });
  it('stops at a gap in the ayah numbers', () => {
    expect(memorizeRun(state(slice(['2:5', '2:6', '2:9'])), 'threeByThree')).toMatchObject({ from: 5, to: 6 });
  });
  it('is null when the slice is missing or finished', () => {
    expect(memorizeRun(state(null), 'kuttab')).toBeNull();
    expect(memorizeRun(undefined, 'kuttab')).toBeNull();
    expect(memorizeRun(state(slice(['2:1', '2:2'], ['2:1', '2:2'])), 'kuttab')).toBeNull();
  });
  it('builds the method route with the daily marker', () => {
    const run = memorizeRun(state(slice(keys)), 'threeByThree')!;
    expect(memorizeRunPath(run, 'threeByThree')).toBe('/memorize/method?chapter=2&from=5&to=7&method=threeByThree&daily=1');
  });
});

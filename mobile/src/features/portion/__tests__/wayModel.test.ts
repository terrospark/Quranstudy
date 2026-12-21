import type { Chapter, DailyPortionSlice, DailyPortionState } from '../../../api/types';
import { copy } from '../../../copy';
import { closestWay, dayDone, doneByLabel, eitherPlan, memorizeRow, wayCard } from '../wayModel';

const slice = (keys: string[], done: string[] = []): DailyPortionSlice => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});

const chapters = [
  { id: 2, nameSimple: 'Al-Baqarah' },
  { id: 3, nameSimple: 'Ali Imran' },
] as Chapter[];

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

describe('wayCard', () => {
  it('names the read slice by surah and range, with progress', () => {
    const c = wayCard(state({ portion: slice(['2:1', '2:2', '2:3', '2:4'], ['2:1']) }), 'read', chapters);
    expect(c.range).toBe('Al-Baqarah 1 to 4');
    expect(c.progress).toBe('1 of 4 ayat read today');
    expect(c.fraction).toBeCloseTo(0.25);
    expect(c.started).toBe(true);
    expect(c.finished).toBe(false);
    expect(c.action).toBe('Continue reading');
    expect(c.path).toBe('/reader/2?verse=2');
  });

  it('names the memorize slice and starts it', () => {
    const c = wayCard(state(), 'memorize', chapters);
    expect(c.range).toBe('Ali Imran 1 to 3');
    expect(c.progress).toBe('0 of 3 ayat memorized today');
    expect(c.started).toBe(false);
    expect(c.action).toBe('Start memorizing');
  });

  it('copes with no slice', () => {
    const c = wayCard(state({ memorize: null }), 'memorize', chapters);
    expect(c.range).toBeNull();
    expect(c.total).toBe(0);
    expect(c.finished).toBe(false);
  });
});

describe('dayDone and doneByLabel', () => {
  it('is done when the server says so', () => {
    const s = state({ today: { ...state().today, completed: true, completedBy: 'memorize' } });
    expect(dayDone(s)).toBe(true);
    expect(doneByLabel(s)).toBe('Done by memorizing');
  });

  it('is done when an enabled way is finished locally', () => {
    const s = state({ memorize: slice(['3:1'], ['3:1']) });
    expect(dayDone(s)).toBe(true);
  });

  it('is not done while nothing is finished, and has no label', () => {
    expect(dayDone(state())).toBe(false);
    expect(doneByLabel(state())).toBeNull();
  });

  it('labels reading', () => {
    const s = state({ today: { ...state().today, completed: true, completedBy: 'read' } });
    expect(doneByLabel(s)).toBe('Done by reading');
  });
});

describe('eitherPlan', () => {
  it('asks how when nothing is started', () => {
    const p = eitherPlan(state(), chapters);
    expect(p.main).toEqual({ kind: 'choose', label: 'Choose how' });
    expect(p.quietChooser).toBe(false);
  });

  it('continues the one way that is started, with a quiet chooser', () => {
    const p = eitherPlan(state({ memorize: slice(['3:1', '3:2', '3:3'], ['3:1']) }), chapters);
    expect(p.main).toEqual({ kind: 'memorize', label: 'Continue memorizing' });
    expect(p.quietChooser).toBe(true);
  });

  it('continues reading when only reading is started', () => {
    const p = eitherPlan(state({ portion: slice(['2:1', '2:2'], ['2:1']) }), chapters);
    expect(p.main).toEqual({ kind: 'read', label: 'Continue reading', path: '/reader/2?verse=2' });
  });

  it('picks the nearer way when both are started', () => {
    const p = eitherPlan(
      state({ portion: slice(['2:1', '2:2', '2:3', '2:4'], ['2:1']), memorize: slice(['3:1', '3:2'], ['3:1']) }),
      chapters,
    );
    expect(p.main.kind).toBe('memorize');
  });
});

describe('closestWay', () => {
  it('marks nothing before anything is started', () => {
    expect(closestWay(state())).toBeNull();
  });
  it('marks the way that is further along', () => {
    expect(closestWay(state({ memorize: slice(['3:1', '3:2'], ['3:1']) }))).toBe('memorize');
  });
  it('marks nothing once the day is done', () => {
    const s = state({ today: { ...state().today, completed: true, completedBy: 'read' }, portion: slice(['2:1'], ['2:1']) });
    expect(closestWay(s)).toBeNull();
  });
});

describe('memorizeRow', () => {
  const withWays = (ways: 'read' | 'memorize' | 'either', over: Partial<DailyPortionState> = {}) => {
    const base = state(over);
    return { ...base, settings: { ...base.settings!, ways } };
  };
  it('shows the title and "n of m" for memorize and either', () => {
    const row = memorizeRow(withWays('either', { memorize: slice(['3:1', '3:2', '3:3'], ['3:1']) }));
    expect(row).toEqual({ title: copy.memorizeTodayRowTitle, detail: copy.memorizeTodayRowDetail(1, 3), done: false });
    expect(memorizeRow(withWays('memorize'))).not.toBeNull();
  });
  it('is done when the slice is finished', () => {
    expect(memorizeRow(withWays('memorize', { memorize: slice(['3:1'], ['3:1']) }))?.done).toBe(true);
  });
  it('is hidden for read only, no slice, no settings and no state', () => {
    expect(memorizeRow(withWays('read'))).toBeNull();
    expect(memorizeRow(withWays('either', { memorize: null }))).toBeNull();
    expect(memorizeRow(state({ settings: null }))).toBeNull();
    expect(memorizeRow(undefined)).toBeNull();
  });
});

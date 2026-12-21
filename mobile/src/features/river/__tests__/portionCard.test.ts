import type { Chapter, DailyPortionState } from '../../../api/types';
import { portionCard } from '../portionCard';

const chapters = [
  { id: 34, nameSimple: 'Saba' },
  { id: 35, nameSimple: 'Fatir' },
] as Chapter[];

const keys = ['34:18', '34:19', '34:20', '34:21', '34:22'];
function state(over: Partial<DailyPortionState> = {}): DailyPortionState {
  return {
    settings: { unit: 'ayahs', amount: 5, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC', includeAdhkar: false },
    today: { date: '2026-11-27', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
    streak: { current: 0, longest: 0, graceAvailable: true, graceUsedOn: null },
    portion: { from: '34:18', to: '34:22', keys, total: 5, done: [], remaining: 5 },
    memorize: null,
    portionError: null,
    ...over,
  };
}

it('asks for a Daily Portion when none is set', () => {
  expect(portionCard(state({ settings: null, portion: null }), chapters, null)).toEqual({ kind: 'unset' });
});

it('names the range, the amount and about how long, and starts at its first ayah', () => {
  expect(portionCard(state(), chapters, '/reader/2?verse=40')).toEqual({
    kind: 'open',
    title: 'Saba 18 to 22',
    detail: '5 ayat · about 3 min',
    done: 0,
    goal: 5,
    unit: 'ayahs',
    action: 'Start reading',
    path: '/reader/34?verse=18',
  });
});

it('continues at the first unread ayah of the portion, not wherever the reader was last', () => {
  const s = state({ portion: { from: '34:18', to: '34:22', keys, total: 5, done: ['34:18', '34:19'], remaining: 3 } });
  const card = portionCard(s, chapters, '/reader/2?verse=40');
  expect(card).toMatchObject({ kind: 'open', action: 'Continue reading', path: '/reader/34?verse=20', done: 2, goal: 5 });
});

it('names both surahs when the portion crosses into the next one', () => {
  const across = ['34:53', '34:54', '35:1', '35:2'];
  const s = state({ portion: { from: '34:53', to: '35:2', keys: across, total: 4, done: [], remaining: 4 } });
  expect(portionCard(s, chapters, null)).toMatchObject({ title: 'Saba 53 – Fatir 2', detail: '5 ayat · about 2 min' });
});

it('with minutes there is no range: read for that long from the reading position', () => {
  const s = state({ settings: { unit: 'minutes', amount: 10, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC', includeAdhkar: false }, portion: null, today: { date: '2026-11-27', amountDone: 4, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } });
  expect(portionCard(s, chapters, '/reader/34?verse=18')).toEqual({
    kind: 'open',
    title: 'Read for 10 minutes',
    detail: 'Saba, from ayah 18',
    done: 4,
    goal: 10,
    unit: 'minutes',
    action: 'Continue reading',
    path: '/reader/34?verse=18',
  });
  expect(portionCard(s, chapters, null)).toMatchObject({ detail: null, path: '/reader/1' });
});

it('once done it is a quiet line that offers to keep reading where the reader stopped', () => {
  const s = state({ today: { date: '2026-11-27', amountDone: 5, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false }, portion: { from: '34:18', to: '34:22', keys, total: 5, done: keys, remaining: 0 } });
  expect(portionCard(s, chapters, '/reader/34?verse=25')).toEqual({ kind: 'done', detail: 'Saba 18 to 22', path: '/reader/34?verse=25' });
  expect(portionCard(s, chapters, null)).toMatchObject({ kind: 'done', path: '/reader/34' });
});

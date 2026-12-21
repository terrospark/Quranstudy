import { renderHook } from '@testing-library/react-native';
import { useChapters, useVerseRange } from '../../../api/queries';
import type { Chapter, DailyPortionState, Verse, Word } from '../../../api/types';
import { useReaderPosition } from '../../../state/readerPosition';
import { useThemeSettings } from '../../../theme/settings';
import { HERO_ARABIC_MAX_WORDS, usePortionHero } from '../usePortionHero';

jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useChapters: jest.fn(),
  useVerseRange: jest.fn(),
}));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const chapters = [{ id: 34, nameSimple: 'Saba' }] as Chapter[];
const keys = ['34:18', '34:19', '34:20', '34:21', '34:22'];
function state(over: Partial<DailyPortionState> = {}): DailyPortionState {
  return {
    settings: { unit: 'ayahs', amount: 5, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC', includeAdhkar: false },
    today: { date: '2026-11-27', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
    streak: { current: 3, longest: 3, graceAvailable: true, graceUsedOn: null },
    portion: { from: '34:18', to: '34:22', keys, total: 5, done: [], remaining: 5 },
    memorize: null,
    portionError: null,
    ...over,
  };
}

// Opaque fixture text (the same string other tests in this repo use); the hook must pass it through untouched.
const TEXT = 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ';
const verse = (words: number): Verse =>
  ({
    id: 1,
    verseKey: '34:18',
    verseNumber: 18,
    textUthmani: TEXT,
    words: [
      ...Array.from({ length: words }, (_, i) => ({ position: i + 1, charType: 'word' }) as Word),
      { position: words + 1, charType: 'end' } as Word,
    ],
    translations: [],
  }) as unknown as Verse;

const verses = (over: object) => (useVerseRange as jest.Mock).mockReturnValue({ data: undefined, error: null, refetch: jest.fn(), ...over });

beforeEach(() => {
  useReaderPosition.setState({ lastReaderPath: null });
  useThemeSettings.setState({ showStats: true });
  (useChapters as jest.Mock).mockReturnValue({ data: chapters });
  verses({ data: [verse(4)] });
});

it('gives the first ayah exactly as fetched when it is short', async () => {
  verses({ data: [verse(HERO_ARABIC_MAX_WORDS)] });
  const { result } = await renderHook(() => usePortionHero(state()));
  expect(result.current).toMatchObject({ kind: 'open', amount: '5 ayat', arabic: TEXT, title: 'Saba 18 to 22', action: 'Start reading', path: '/reader/34?verse=18' });
});

it('gives no Arabic for a long first ayah', async () => {
  verses({ data: [verse(HERO_ARABIC_MAX_WORDS + 1)] });
  const { result } = await renderHook(() => usePortionHero(state()));
  expect(result.current).toMatchObject({ kind: 'open', arabic: null, title: 'Saba 18 to 22' });
});

it('gives no Arabic for a minutes portion', async () => {
  const { result } = await renderHook(() =>
    usePortionHero(state({ settings: { unit: 'minutes', amount: 10, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC', includeAdhkar: false }, portion: null })),
  );
  expect(result.current).toMatchObject({ kind: 'open', amount: '10 minutes', arabic: null });
  expect(useVerseRange).toHaveBeenCalledWith(0, 0, 0, expect.anything());
});

it('gives no Arabic while the verse is missing or failed, and still an action', async () => {
  verses({ data: undefined, error: new Error('offline') });
  const { result } = await renderHook(() => usePortionHero(state()));
  expect(result.current).toMatchObject({ kind: 'open', arabic: null, amount: '5 ayat', title: 'Saba 18 to 22', action: 'Start reading', path: '/reader/34?verse=18' });
});

it('hides the streak when stats are off', async () => {
  const done = state({ today: { date: '2026-11-27', amountDone: 5, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } });
  expect((await renderHook(() => usePortionHero(done))).result.current).toMatchObject({ kind: 'done', read: '5 ayat read today', streak: '3 days flowing', detail: 'Saba 18 to 22' });
  useThemeSettings.setState({ showStats: false });
  expect((await renderHook(() => usePortionHero(done))).result.current).toMatchObject({ kind: 'done', streak: null });
});

it('asks for just the first ayah, not its surah', async () => {
  await renderHook(() => usePortionHero(state()));
  expect(useVerseRange).toHaveBeenCalledWith(34, 18, 18, expect.anything());
});

it('is hidden without a state and unset without a Daily Portion', async () => {
  expect((await renderHook(() => usePortionHero(undefined))).result.current).toEqual({ kind: 'hidden' });
  expect((await renderHook(() => usePortionHero(state({ settings: null, portion: null })))).result.current).toEqual({ kind: 'unset' });
});

describe('ways', () => {
  const slice = (ks: string[], done: string[] = []) => ({ from: ks[0], to: ks[ks.length - 1], keys: ks, total: ks.length, done, remaining: ks.length - done.length });
  const settings = (ways: 'read' | 'memorize' | 'either') => ({
    unit: 'ayahs' as const,
    amount: 5,
    reminderTime: null,
    ways,
    memorizeUnit: 'ayahs' as const,
    memorizeAmount: 3,
    memorizeStartPosition: null,
    timezone: 'UTC', includeAdhkar: false,
  });
  const mem = ['34:1', '34:2', '34:3'];

  it('memorize: shows the memorize slice and opens the memorize screen', async () => {
    const s = state({ settings: settings('memorize'), portion: null, memorize: slice(mem, ['34:1']) });
    const { result } = await renderHook(() => usePortionHero(s));
    expect(result.current).toMatchObject({
      kind: 'open',
      way: 'memorize',
      amount: '3 ayat',
      title: 'Saba 1 to 3',
      action: 'Continue memorizing',
      done: 1,
      goal: 3,
      progressLabel: '1 of 3 ayat memorized today',
      go: { kind: 'memorize' },
    });
    expect(useVerseRange).toHaveBeenCalledWith(34, 1, 1, expect.anything());
  });

  it('either: both progresses, and Choose how when nothing is started', async () => {
    const s = state({ settings: settings('either'), memorize: slice(mem) });
    const { result } = await renderHook(() => usePortionHero(s));
    expect(result.current).toMatchObject({
      kind: 'either',
      summary: 'Read 5 ayat · or memorize 3 ayat',
      action: 'Choose how',
      go: { kind: 'choose' },
      chooser: false,
    });
    const v = result.current as { rows: { way: string; progress: string; fraction: number }[] };
    expect(v.rows.map((r) => r.progress)).toEqual(['0 of 5 ayat read today', '0 of 3 ayat memorized today']);
    expect(useVerseRange).toHaveBeenCalledWith(0, 0, 0, expect.anything());
  });

  it('either: continues the way that is started and keeps a quiet chooser', async () => {
    const s = state({ settings: settings('either'), memorize: slice(mem, ['34:1']) });
    const { result } = await renderHook(() => usePortionHero(s));
    expect(result.current).toMatchObject({ kind: 'either', action: 'Continue memorizing', go: { kind: 'memorize' }, chooser: true });
  });

  it('either: reading started continues reading', async () => {
    const s = state({
      settings: settings('either'),
      portion: slice(keys, ['34:18']),
      memorize: slice(mem),
    });
    const { result } = await renderHook(() => usePortionHero(s));
    expect(result.current).toMatchObject({ kind: 'either', action: 'Continue reading', go: { kind: 'read', path: '/reader/34?verse=19' }, chooser: true });
  });

  it('done by memorizing says so, with the memorized count', async () => {
    const s = state({
      settings: settings('either'),
      today: { date: 'd', amountDone: 0, completed: true, completedBy: 'memorize', memorizeDone: 3, adhkarMorning: false, adhkarEvening: false },
      memorize: slice(mem, mem),
    });
    const { result } = await renderHook(() => usePortionHero(s));
    expect(result.current).toMatchObject({
      kind: 'done',
      by: 'Done by memorizing',
      read: '3 ayat memorized today',
      detail: 'Saba 1 to 3',
      action: 'Choose how',
      go: { kind: 'choose' },
    });
  });

  it('done by reading in an either day says so', async () => {
    const s = state({
      settings: settings('either'),
      today: { date: 'd', amountDone: 5, completed: true, completedBy: 'read', memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
      portion: slice(keys, keys),
      memorize: slice(mem),
    });
    const { result } = await renderHook(() => usePortionHero(s));
    expect(result.current).toMatchObject({ kind: 'done', by: 'Done by reading', read: '5 ayat read today', detail: 'Saba 18 to 22' });
  });

  it('a memorize-only day that is done keeps going with memorizing', async () => {
    const s = state({
      settings: settings('memorize'),
      portion: null,
      today: { date: 'd', amountDone: 0, completed: true, completedBy: 'memorize', memorizeDone: 3, adhkarMorning: false, adhkarEvening: false },
      memorize: slice(mem, mem),
    });
    const { result } = await renderHook(() => usePortionHero(s));
    expect(result.current).toMatchObject({ kind: 'done', by: 'Done by memorizing', action: 'Continue memorizing', go: { kind: 'memorize' } });
  });

  it('read-only days carry no way label and keep Keep reading', async () => {
    const done = state({ today: { date: 'd', amountDone: 5, completed: true, completedBy: 'read', memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } });
    const { result } = await renderHook(() => usePortionHero(done));
    expect(result.current).toMatchObject({ kind: 'done', by: null, action: 'Keep reading', go: { kind: 'read' } });
  });

  it('shows a juz amount as juz, not minutes', async () => {
    const s = state({ settings: { ...settings('read'), unit: 'juz', amount: 2 }, portion: slice(keys) });
    const { result } = await renderHook(() => usePortionHero(s));
    expect(result.current).toMatchObject({ kind: 'open', amount: '2 juz' });
    expect((result.current as { progressLabel: string }).progressLabel).toBe('0 of 2 juz read');
  });
});

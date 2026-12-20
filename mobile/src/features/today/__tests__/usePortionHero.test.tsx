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
    settings: { unit: 'ayahs', amount: 5, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC' },
    today: { date: '2026-11-27', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0 },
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
    usePortionHero(state({ settings: { unit: 'minutes', amount: 10, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC' }, portion: null })),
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
  const done = state({ today: { date: '2026-11-27', amountDone: 5, completed: true, completedBy: null, memorizeDone: 0 } });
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
